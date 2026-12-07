package com.spiceroad.service;

import com.spiceroad.model.SRTOrder.OrderItem;
import com.spiceroad.model.SRTStation;
import com.spiceroad.repository.SRTStationRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.Response;
import org.jboss.logging.Logger;
import software.amazon.awssdk.services.dynamodb.model.ConditionalCheckFailedException;
import software.amazon.awssdk.services.dynamodb.model.DynamoDbException;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** Kitchen stations of the restaurant: who may edit them, and the rules every saved set must meet. */
@ApplicationScoped
public class StationService {

    public static final int CURRENT_ENTITY_VERSION = 1;
    private static final Pattern STATION_ID = Pattern.compile("station-\\d{1,6}");
    private static final String PENDING_ID = "pending";
    private static final Logger LOG = Logger.getLogger(StationService.class);

    @Inject
    SRTStationRepository repository;

    public List<SRTStation> list() {
        return repository.list();
    }

    public SRTStation get(String id) {
        return load(requireValidId(id));
    }

    /** Routing view of the current stations, for stamping order lines. */
    public List<StationRouter.Station> routingStations() {
        return repository.list().stream().map(StationService::toRouting).toList();
    }

    /** Routing facts of one station for the kitchen filter; 400 for a bad id, 404 if it does not exist. */
    public StationRouter.Station routingStation(String id) {
        return toRouting(load(requireValidId(id)));
    }

    /**
     * Stamps each line with its station. If the stations cannot be read the order is still taken,
     * with unstamped lines that only show-all screens display, because losing an order is worse
     * than a mis-routed one.
     */
    public void stamp(List<OrderItem> lines) {
        List<StationRouter.Station> stations;
        try {
            stations = routingStations();
        } catch (DynamoDbException e) {
            LOG.errorf(e, "Could not read stations, order lines left unrouted");
            stations = List.of();
        }
        StationRouter.assign(lines, stations);
    }

    public SRTStation create(SRTStation request) {
        if (request == null) {
            throw new BadRequestException("Station is required");
        }
        List<SRTStation> existing = repository.list();
        SRTStation station = build(PENDING_ID, request, existing.size());
        validateWith(existing, station);

        station.setId(repository.nextId());
        try {
            repository.create(station);
        } catch (ConditionalCheckFailedException e) {
            throw new ClientErrorException("Could not create the station, please try again", Response.Status.CONFLICT);
        }
        LOG.infof("Station created: %s", station.getId());
        return station;
    }

    public SRTStation update(String id, SRTStation request) {
        requireValidId(id);
        if (request == null) {
            throw new BadRequestException("Station is required");
        }
        SRTStation current = load(id);
        List<SRTStation> others = repository.list().stream().filter(s -> !s.getId().equals(id)).toList();
        SRTStation station = build(id, request, current.getSortOrder() == null ? 0 : current.getSortOrder());
        validateWith(others, station);
        try {
            repository.replace(station);
        } catch (ConditionalCheckFailedException e) {
            throw new NotFoundException("Station not found");
        }
        LOG.infof("Station updated: %s", id);
        return station;
    }

    public void delete(String id) {
        load(requireValidId(id));
        repository.delete(id);
        LOG.infof("Station deleted: %s", id);
    }

    private SRTStation load(String id) {
        SRTStation station = repository.get(id);
        if (station == null) {
            throw new NotFoundException("Station not found");
        }
        return station;
    }

    private static String requireValidId(String id) {
        if (id == null || !STATION_ID.matcher(id).matches()) {
            throw new BadRequestException("Station id is not valid");
        }
        return id;
    }

    /** Server-owned fields (id, keys, version) never come from the request body. */
    private static SRTStation build(String id, SRTStation request, int defaultSortOrder) {
        SRTStation station = new SRTStation();
        station.setId(id);
        station.setName(StationPolicy.cleanName(request.getName()));
        station.setShowAll(request.isShowAll());
        station.setCategories(request.isShowAll() ? List.of() : StationPolicy.cleanCategories(request.getCategories()));
        station.setSortOrder(StationPolicy.cleanSortOrder(request.getSortOrder(), defaultSortOrder));
        station.setEntityVersion(CURRENT_ENTITY_VERSION);
        return station;
    }

    private static void validateWith(List<SRTStation> others, SRTStation candidate) {
        List<StationRouter.Station> all = new ArrayList<>(others.stream().map(StationService::toRouting).toList());
        all.add(toRouting(candidate));
        StationRouter.validate(all);
    }

    private static StationRouter.Station toRouting(SRTStation station) {
        return new StationRouter.Station(station.getId(), station.isShowAll(),
                station.getCategories() == null ? List.of() : station.getCategories());
    }
}
