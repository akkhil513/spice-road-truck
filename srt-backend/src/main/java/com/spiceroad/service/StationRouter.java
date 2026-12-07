package com.spiceroad.service;

import com.spiceroad.model.SRTOrder.OrderItem;
import jakarta.ws.rs.BadRequestException;
import lombok.NonNull;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Decides which kitchen station an order line belongs to and who may see it. Pure logic with no
 * database access, so every rule can be tested offline. Stations are data, so nothing here is
 * specific to one restaurant.
 */
public final class StationRouter {

    public static final int MAX_STATIONS = 10;
    public static final int MAX_CATEGORIES_PER_STATION = 20;
    public static final int MAX_CATEGORY_LENGTH = 40;

    private StationRouter() {
    }

    /** The routing facts of one station; the stored station record maps onto this. */
    public record Station(String id, boolean showAll, List<String> categories) {
    }

    /** Lower-case, trimmed form used for every category comparison; null becomes empty. */
    public static String normalize(String category) {
        return category == null ? "" : category.trim().toLowerCase(Locale.ROOT);
    }

    /**
     * The station that owns this category, or null when none does (the line is then unassigned
     * and only show-all stations see it). Show-all stations never own a category.
     */
    public static String stationFor(String category, List<Station> stations) {
        String wanted = normalize(category);
        if (wanted.isEmpty() || stations == null) {
            return null;
        }
        for (Station station : stations) {
            if (station.showAll() || station.categories() == null) {
                continue;
            }
            for (String owned : station.categories()) {
                if (wanted.equals(normalize(owned))) {
                    return station.id();
                }
            }
        }
        return null;
    }

    /** True when a screen of {@code station} may see a line stamped with {@code lineStationId}. */
    public static boolean canSee(Station station, String lineStationId) {
        if (station == null) {
            return false;
        }
        return station.showAll() || (lineStationId != null && lineStationId.equals(station.id()));
    }

    /** Rejects a station set that breaks the rules; the same checks run before any save. */
    public static void validate(List<Station> stations) {
        if (stations == null) {
            return;
        }
        if (stations.size() > MAX_STATIONS) {
            throw new BadRequestException("A restaurant can have at most " + MAX_STATIONS + " stations");
        }
        Set<String> ids = new HashSet<>();
        Set<String> owned = new HashSet<>();
        for (Station station : stations) {
            if (station.id() == null || station.id().isBlank() || !ids.add(station.id())) {
                throw new BadRequestException("Every station needs its own id");
            }
            List<String> categories = getCategories(station);
            for (String category : categories) {
                String key = normalize(category);
                if (key.isEmpty() || key.length() > MAX_CATEGORY_LENGTH) {
                    throw new BadRequestException("Category names must be 1 to " + MAX_CATEGORY_LENGTH + " characters");
                }
                if (!owned.add(key)) {
                    throw new BadRequestException("Category '" + category.trim() + "' is already used by another station");
                }
            }
        }
    }

    private static @NonNull List<String> getCategories(Station station) {
        List<String> categories = station.categories() == null ? List.of() : station.categories();
        if (station.showAll() && !categories.isEmpty()) {
            throw new BadRequestException("A show-all station cannot also list categories");
        }
        if (!station.showAll() && categories.isEmpty()) {
            throw new BadRequestException("A station needs at least one category or show-all");
        }
        if (categories.size() > MAX_CATEGORIES_PER_STATION) {
            throw new BadRequestException("A station can have at most " + MAX_CATEGORIES_PER_STATION + " categories");
        }
        return categories;
    }

    /** Stamps each line with the station that owns its category; unmatched lines get null. */
    public static void assign(List<OrderItem> lines, List<Station> stations) {
        if (lines == null) {
            return;
        }
        for (OrderItem line : lines) {
            line.setStationId(stationFor(line.getCategory(), stations));
        }
    }
}
