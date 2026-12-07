package com.spiceroad.service;

import com.spiceroad.config.OrderSettings;
import com.spiceroad.model.SRTOrder;
import com.spiceroad.repository.SRTOrderRepository;
import com.spiceroad.security.StationScope;
import jakarta.annotation.PostConstruct;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.Response;
import org.jboss.logging.Logger;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;

import java.time.Clock;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.regex.Pattern;

/** What the kitchen screen reads and does: see open tickets, tick, clear and recall items. */
@ApplicationScoped
public class KitchenService {

    private static final Logger LOG = Logger.getLogger(KitchenService.class);
    private static final Pattern ORDER_KEY = Pattern.compile("\\d{4}-\\d{2}-\\d{2}_[A-Z]{2,3}-\\d{3,}");
    private static final Pattern LINE_ID = Pattern.compile("L\\d{1,3}");

    @Inject
    SRTOrderRepository orderRepository;

    @Inject
    OrderSettings settings;

    @Inject
    StationService stationService;

    private Clock clock;

    @PostConstruct
    void init() {
        clock = Clock.system(ZoneId.of(settings.timezone()));
    }

    /**
     * Active tickets: open orders already sent to the kitchen, oldest first. With
     * {@code completed} the finished (completed or cancelled) kitchen orders of one business
     * day instead, newest first. With a {@code stationId} each ticket shows only that station's
     * lines and tickets with none of its lines are left out.
     */
    public List<KitchenOrder> getKitchenOrders(boolean completed, String date, Integer limit, String after,
                                               String stationId) {
        StationRouter.Station station = stationId == null || stationId.isBlank()
                ? null : stationService.routingStation(stationId.trim());
        int pageSize = OrderService.pageSize(limit);
        List<SRTOrder> orders;
        if (completed) {
            String businessDate = date == null || date.isBlank()
                    ? BusinessDay.of(ZonedDateTime.now(clock), settings.businessDayStartHour()).toString()
                    : OrderService.parseDate(date);
            orders = orderRepository.getOrdersForDate(businessDate, pageSize, after).stream()
                    .filter(o -> o.getSentToKitchenAt() != null && OrderStatus.parse(o.getStatus()).isFinal())
                    .toList();
        } else {
            orders = orderRepository.getOpenOrders(pageSize, after, true);
        }
        if (station == null) {
            return orders.stream().map(KitchenOrder::from).toList();
        }
        return orders.stream()
                .map(o -> KitchenOrder.forStation(o, station))
                .filter(k -> !k.items().isEmpty())
                .toList();
    }

    /** {@code scopedStation} is the station a station-screen session is tied to (null otherwise); it may only touch its own lines. */
    public KitchenOrder setItemStatus(String sk, String lineId, String fromValue, String toValue,
                                      String scopedStation) {
        if (sk == null || !ORDER_KEY.matcher(sk).matches()) {
            throw new BadRequestException("Order key is not valid");
        }
        if (lineId == null || !LINE_ID.matcher(lineId).matches()) {
            throw new BadRequestException("Item id is not valid");
        }
        ItemStatus from;
        ItemStatus to;
        try {
            from = ItemStatus.parse(fromValue);
            to = ItemStatus.parse(toValue);
        } catch (IllegalArgumentException e) {
            throw new BadRequestException(e.getMessage());
        }

        SRTOrder current = orderRepository.getOrder(sk);
        if (current == null) {
            throw new NotFoundException("Order not found");
        }
        if (scopedStation != null) {
            boolean allowed = current.getItems() != null && current.getItems().stream()
                    .anyMatch(i -> lineId.equals(i.getLineId()) && StationScope.canTouchLine(scopedStation, i.getStationId()));
            if (!allowed) {
                throw new ForbiddenException("This item belongs to another station");
            }
        }
        ItemTransition.Plan plan = ItemTransition.plan(current, lineId, from, to);
        try {
            SRTOrder updated = orderRepository.updateItemStatus(sk, plan.index(), lineId, from.name(), to.name(),
                    plan.seenOrderStatus().name(), plan.newOrderStatus().name(), plan.seenRevision());
            LOG.infof("Order %s item %s: %s -> %s (order %s)", current.getOrderNumber(), lineId, from, to,
                    plan.newOrderStatus());
            // A station screen only gets back its own station's lines.
            return scopedStation == null ? KitchenOrder.from(updated)
                    : KitchenOrder.forStation(updated, stationService.routingStation(scopedStation));
        } catch (ConditionalCheckFailedException e) {
            throw new ClientErrorException("Item was changed on another screen, please refresh", Response.Status.CONFLICT);
        }
    }
}
