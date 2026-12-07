package com.spiceroad.security;

import jakarta.ws.rs.ForbiddenException;

/**
 * What a station-screen session may do. A session tied to a station can only use the kitchen
 * routes for that station; every other route is closed to it. Pure rules, no I/O.
 */
public final class StationScope {

    /** Name of the identity attribute that carries the station id of a station-screen session. */
    public static final String ATTRIBUTE = "stationId";

    private StationScope() {
    }

    /** Paths a station-tied session may call (the kitchen screen and its own session). */
    public static boolean isPathAllowed(String path) {
        String p = path == null ? "" : path.replaceAll("^/+", "");
        return p.equals("srt/v1/kitchen/orders")
                || p.startsWith("srt/v1/kitchen/orders/")
                || p.equals("srt/v1/auth/me")
                || p.equals("srt/v1/auth/logout");
    }

    /**
     * The station a kitchen request really uses. An unrestricted session (scoped is null) gets
     * what it asked for; a station session always gets its own station and is refused if it asks
     * for another.
     */
    public static String effectiveStation(String requested, String scoped) {
        String wanted = requested == null || requested.isBlank() ? null : requested.trim();
        if (scoped == null) {
            return wanted;
        }
        if (wanted != null && !wanted.equals(scoped)) {
            throw new ForbiddenException("This screen can only use its own station");
        }
        return scoped;
    }

    /** True if a session may act on an order line stamped with this station. */
    public static boolean canTouchLine(String scoped, String lineStationId) {
        return scoped == null || scoped.equals(lineStationId);
    }
}
