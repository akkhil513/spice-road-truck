package com.spiceroad.service;

import com.spiceroad.model.SRTOrder.OrderItem;
import com.spiceroad.service.StationRouter.Station;
import jakarta.ws.rs.BadRequestException;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StationRouterTest {

    private static final Station ALL = new Station("main", true, List.of());
    private static final Station APPS = new Station("apps", false, List.of("Appetizers", "Chaat"));
    private static final Station GRILL = new Station("grill", false, List.of("Main Course"));
    private static final List<Station> STATIONS = List.of(ALL, APPS, GRILL);

    @Test
    void routesByCategoryIgnoringCaseAndSpaces() {
        assertEquals("apps", StationRouter.stationFor("  appetizers ", STATIONS));
        assertEquals("apps", StationRouter.stationFor("CHAAT", STATIONS));
        assertEquals("grill", StationRouter.stationFor("main course", STATIONS));
    }

    @Test
    void unknownBlankOrNullCategoryIsUnassigned() {
        assertNull(StationRouter.stationFor("Desserts", STATIONS));
        assertNull(StationRouter.stationFor("  ", STATIONS));
        assertNull(StationRouter.stationFor(null, STATIONS));
        assertNull(StationRouter.stationFor("Appetizers", null));
    }

    @Test
    void showAllStationNeverOwnsACategory() {
        assertNull(StationRouter.stationFor("Appetizers", List.of(ALL)));
    }

    @Test
    void showAllSeesEverythingIncludingUnassigned() {
        assertTrue(StationRouter.canSee(ALL, "apps"));
        assertTrue(StationRouter.canSee(ALL, null));
    }

    @Test
    void categoryStationSeesOnlyItsOwnLines() {
        assertTrue(StationRouter.canSee(APPS, "apps"));
        assertFalse(StationRouter.canSee(APPS, "grill"));
        assertFalse(StationRouter.canSee(APPS, null));
        assertFalse(StationRouter.canSee(null, "apps"));
    }

    private static OrderItem line(String category) {
        OrderItem item = new OrderItem();
        item.setCategory(category);
        return item;
    }

    @Test
    void assignStampsMatchingLinesAndLeavesTheRestUnassigned() {
        OrderItem starter = line("Appetizers");
        OrderItem main = line(" main course");
        OrderItem dessert = line("Desserts");
        OrderItem noCategory = line(null);

        StationRouter.assign(List.of(starter, main, dessert, noCategory), STATIONS);

        assertEquals("apps", starter.getStationId());
        assertEquals("grill", main.getStationId());
        assertNull(dessert.getStationId());
        assertNull(noCategory.getStationId());
    }

    @Test
    void assignClearsAStaleStationWhenTheCategoryNoLongerMatches() {
        OrderItem item = line("Desserts");
        item.setStationId("apps");

        StationRouter.assign(List.of(item), STATIONS);

        assertNull(item.getStationId());
    }

    @Test
    void assignToleratesNullOrEmptyInput() {
        StationRouter.assign(null, STATIONS);
        StationRouter.assign(List.of(), STATIONS);
        OrderItem item = line("Appetizers");
        StationRouter.assign(List.of(item), List.of());
        assertNull(item.getStationId());
    }

    @Test
    void acceptsAValidSetAndAnEmptyOne() {
        StationRouter.validate(STATIONS);
        StationRouter.validate(List.of());
        StationRouter.validate(null);
    }

    @Test
    void rejectsACategoryUsedByTwoStations() {
        List<Station> bad = List.of(APPS, new Station("other", false, List.of(" appetizers")));
        assertThrows(BadRequestException.class, () -> StationRouter.validate(bad));
    }

    @Test
    void rejectsDuplicateOrBlankIds() {
        assertThrows(BadRequestException.class, () -> StationRouter.validate(
                List.of(APPS, new Station("apps", false, List.of("Soups")))));
        assertThrows(BadRequestException.class, () -> StationRouter.validate(
                List.of(new Station(" ", false, List.of("Soups")))));
    }

    @Test
    void rejectsShowAllWithCategoriesAndEmptyCategoryStations() {
        assertThrows(BadRequestException.class, () -> StationRouter.validate(
                List.of(new Station("a", true, List.of("Soups")))));
        assertThrows(BadRequestException.class, () -> StationRouter.validate(
                List.of(new Station("a", false, List.of()))));
    }

    @Test
    void enforcesSizeLimits() {
        List<Station> tooMany = new ArrayList<>();
        for (int i = 0; i <= StationRouter.MAX_STATIONS; i++) {
            tooMany.add(new Station("s" + i, false, List.of("c" + i)));
        }
        assertThrows(BadRequestException.class, () -> StationRouter.validate(tooMany));

        assertThrows(BadRequestException.class, () -> StationRouter.validate(
                List.of(new Station("a", false, List.of("x".repeat(StationRouter.MAX_CATEGORY_LENGTH + 1))))));

        List<String> manyCategories = new ArrayList<>();
        for (int i = 0; i <= StationRouter.MAX_CATEGORIES_PER_STATION; i++) {
            manyCategories.add("c" + i);
        }
        assertThrows(BadRequestException.class, () -> StationRouter.validate(
                List.of(new Station("a", false, manyCategories))));
    }
}
