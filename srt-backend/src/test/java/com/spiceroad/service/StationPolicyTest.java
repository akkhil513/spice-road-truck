package com.spiceroad.service;

import jakarta.ws.rs.BadRequestException;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class StationPolicyTest {

    @Test
    void trimsTheName() {
        assertEquals("Grill", StationPolicy.cleanName("  Grill "));
    }

    @Test
    void rejectsBlankTooLongAndControlCharacterNames() {
        assertThrows(BadRequestException.class, () -> StationPolicy.cleanName(null));
        assertThrows(BadRequestException.class, () -> StationPolicy.cleanName("   "));
        assertThrows(BadRequestException.class,
                () -> StationPolicy.cleanName("x".repeat(StationPolicy.MAX_NAME_LENGTH + 1)));
        assertThrows(BadRequestException.class, () -> StationPolicy.cleanName("Gr\nill"));
        assertEquals("x".repeat(StationPolicy.MAX_NAME_LENGTH),
                StationPolicy.cleanName("x".repeat(StationPolicy.MAX_NAME_LENGTH)));
    }

    @Test
    void trimsCategoriesDropsBlanksAndRepeatsKeepingTheFirstSpelling() {
        List<String> cleaned = StationPolicy.cleanCategories(
                Arrays.asList(" Appetizers ", "appetizers", "", "  ", null, "Chaat"));
        assertEquals(List.of("Appetizers", "Chaat"), cleaned);
    }

    @Test
    void missingCategoriesBecomeAnEmptyList() {
        assertEquals(List.of(), StationPolicy.cleanCategories(null));
    }

    @Test
    void sortOrderUsesTheFallbackOrAValidValue() {
        assertEquals(3, StationPolicy.cleanSortOrder(null, 3));
        assertEquals(0, StationPolicy.cleanSortOrder(0, 3));
        assertEquals(99, StationPolicy.cleanSortOrder(99, 3));
        assertThrows(BadRequestException.class, () -> StationPolicy.cleanSortOrder(-1, 3));
        assertThrows(BadRequestException.class, () -> StationPolicy.cleanSortOrder(100, 3));
    }
}
