package com.spiceroad.service;

import com.spiceroad.model.SRTOrder;
import com.spiceroad.model.SRTOrder.OrderItem;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class KitchenOrderTest {

    @Test
    void showsOnlyWhatTheKitchenNeeds() {
        OrderItem item = new OrderItem();
        item.setId("dish-1");
        item.setLineId("L1");
        item.setName("Chicken Dum Biryani");
        item.setPrice(9.99);
        item.setQuantity(2);
        item.setItemStatus("TICKED");

        SRTOrder order = new SRTOrder();
        order.setSk("2026-11-08_SRT-001");
        order.setOrderNumber("SRT-001");
        order.setSource("ONLINE");
        order.setOrderType("TO_GO");
        order.setCustomerName("Akki");
        order.setCustomerEmail("secret@example.com");
        order.setCustomerPhone("+14045550142");
        order.setCardLast4("4242");
        order.setGrandTotal(21.58);
        order.setStatus("PREPARING");
        order.setOrderTime("11:42 AM");
        order.setSentToKitchenAt("2026-11-08T16:42:00Z");
        order.setItems(List.of(item));

        KitchenOrder view = KitchenOrder.from(order);

        assertEquals("SRT-001", view.orderNumber());
        assertEquals("Akki", view.customerName());
        assertEquals(1, view.items().size());
        assertEquals("L1", view.items().get(0).lineId());
        assertEquals(2, view.items().get(0).quantity());
        assertEquals("TICKED", view.items().get(0).itemStatus());

        String text = view.toString();
        assertFalse(text.contains("secret@example.com"));
        assertFalse(text.contains("+14045550142"));
        assertFalse(text.contains("4242"));
        assertFalse(text.contains("21.58"));
        assertFalse(text.contains("9.99"));
    }

    @Test
    void handlesMissingItemsAndStoredStatuses() {
        SRTOrder empty = new SRTOrder();
        assertEquals(List.of(), KitchenOrder.from(empty).items());

        OrderItem old = new OrderItem();
        old.setLineId("L1");
        SRTOrder order = new SRTOrder();
        order.setItems(Arrays.asList(old));
        assertEquals("PENDING", KitchenOrder.from(order).items().get(0).itemStatus());
    }

    private static OrderItem line(String lineId, String stationId) {
        OrderItem item = new OrderItem();
        item.setLineId(lineId);
        item.setName("Dish " + lineId);
        item.setQuantity(1);
        item.setStationId(stationId);
        return item;
    }

    private static SRTOrder mixedOrder() {
        SRTOrder order = new SRTOrder();
        order.setSk("2026-11-08_SRT-002");
        order.setItems(List.of(line("L1", "apps"), line("L2", "grill"), line("L3", null)));
        return order;
    }

    @Test
    void aStationSeesOnlyItsOwnLines() {
        StationRouter.Station apps = new StationRouter.Station("apps", false, List.of("Appetizers"));

        KitchenOrder view = KitchenOrder.forStation(mixedOrder(), apps);

        assertEquals(1, view.items().size());
        assertEquals("L1", view.items().get(0).lineId());
        assertEquals("apps", view.items().get(0).stationId());
    }

    @Test
    void aShowAllStationSeesEveryLineIncludingUnassigned() {
        StationRouter.Station main = new StationRouter.Station("main", true, List.of());

        KitchenOrder view = KitchenOrder.forStation(mixedOrder(), main);

        assertEquals(3, view.items().size());
    }

    @Test
    void aStationWithNoMatchingLinesGetsAnEmptyTicket() {
        StationRouter.Station bar = new StationRouter.Station("bar", false, List.of("Drinks"));

        assertEquals(0, KitchenOrder.forStation(mixedOrder(), bar).items().size());
    }

    @Test
    void withoutAStationEveryLineIsShown() {
        assertEquals(3, KitchenOrder.from(mixedOrder()).items().size());
    }
}
