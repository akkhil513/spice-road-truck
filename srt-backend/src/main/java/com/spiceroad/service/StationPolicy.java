package com.spiceroad.service;

import jakarta.ws.rs.BadRequestException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Cleans station input from the client. Pure logic, no database access. */
public final class StationPolicy {

    public static final int MAX_NAME_LENGTH = 40;
    public static final int MAX_SORT_ORDER = 99;

    private StationPolicy() {
    }

    /** Trimmed name of 1 to {@value #MAX_NAME_LENGTH} characters, without control characters. */
    public static String cleanName(String name) {
        String cleaned = name == null ? "" : name.trim();
        if (cleaned.isEmpty() || cleaned.length() > MAX_NAME_LENGTH) {
            throw new BadRequestException("Station name must be 1 to " + MAX_NAME_LENGTH + " characters");
        }
        if (cleaned.chars().anyMatch(Character::isISOControl)) {
            throw new BadRequestException("Station name has invalid characters");
        }
        return cleaned;
    }

    /**
     * Trimmed categories with blanks removed and repeats (ignoring case) dropped, first spelling
     * kept. Length and overlap rules are enforced by {@link StationRouter#validate}.
     */
    public static List<String> cleanCategories(List<String> categories) {
        if (categories == null) {
            return List.of();
        }
        Set<String> seen = new HashSet<>();
        List<String> cleaned = new ArrayList<>();
        for (String category : categories) {
            String trimmed = category == null ? "" : category.trim();
            if (!trimmed.isEmpty() && seen.add(StationRouter.normalize(trimmed))) {
                cleaned.add(trimmed);
            }
        }
        return cleaned;
    }

    /** Screen position 0 to {@value #MAX_SORT_ORDER}, or the given fallback when not supplied. */
    public static int cleanSortOrder(Integer sortOrder, int fallback) {
        if (sortOrder == null) {
            return fallback;
        }
        if (sortOrder < 0 || sortOrder > MAX_SORT_ORDER) {
            throw new BadRequestException("Sort order must be between 0 and " + MAX_SORT_ORDER);
        }
        return sortOrder;
    }
}
