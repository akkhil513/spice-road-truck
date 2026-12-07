package com.spiceroad.security;

import jakarta.ws.rs.ForbiddenException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class StationScopeTest {

    @Test
    void anUnrestrictedSessionGetsWhatItAsksFor() {
        assertEquals("station-4", StationScope.effectiveStation("station-4", null));
        assertEquals("station-4", StationScope.effectiveStation(" station-4 ", null));
        assertNull(StationScope.effectiveStation(null, null));
        assertNull(StationScope.effectiveStation("  ", null));
    }

    @Test
    void aStationSessionAlwaysGetsItsOwnStation() {
        assertEquals("station-4", StationScope.effectiveStation(null, "station-4"));
        assertEquals("station-4", StationScope.effectiveStation("", "station-4"));
        assertEquals("station-4", StationScope.effectiveStation("station-4", "station-4"));
    }

    @Test
    void aStationSessionCannotAskForAnotherStation() {
        assertThrows(ForbiddenException.class, () -> StationScope.effectiveStation("station-5", "station-4"));
    }

    @Test
    void stationSessionsMayOnlyTouchTheirOwnLines() {
        assertTrue(StationScope.canTouchLine(null, "station-4"));
        assertTrue(StationScope.canTouchLine(null, null));
        assertTrue(StationScope.canTouchLine("station-4", "station-4"));
        assertFalse(StationScope.canTouchLine("station-4", "station-5"));
        assertFalse(StationScope.canTouchLine("station-4", null));
    }

    @Test
    void stationSessionsOnlyReachTheKitchenAndTheirOwnSession() {
        assertTrue(StationScope.isPathAllowed("/srt/v1/kitchen/orders"));
        assertTrue(StationScope.isPathAllowed("srt/v1/kitchen/orders"));
        assertTrue(StationScope.isPathAllowed("/srt/v1/kitchen/orders/2026-12-06_SRT-001/items/L1/status"));
        assertTrue(StationScope.isPathAllowed("/srt/v1/auth/me"));
        assertTrue(StationScope.isPathAllowed("/srt/v1/auth/logout"));
        assertFalse(StationScope.isPathAllowed("/srt/v1/counter/orders"));
        assertFalse(StationScope.isPathAllowed("/srt/v1/pos/staff"));
        assertFalse(StationScope.isPathAllowed("/srt/v1/pos/me/pin"));
        assertFalse(StationScope.isPathAllowed("/srt/v1/stations"));
        assertFalse(StationScope.isPathAllowed("/srt/v1/kitchen/ordersX"));
        assertFalse(StationScope.isPathAllowed(null));
    }
}
