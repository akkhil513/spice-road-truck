package com.spiceroad.service;

import jakarta.ws.rs.BadRequestException;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PinPolicyTest {

    @Test
    void wellFormedMeansExactlySixDigits() {
        assertTrue(PinPolicy.isWellFormed("482915"));
        assertFalse(PinPolicy.isWellFormed("48291"));
        assertFalse(PinPolicy.isWellFormed("4829155"));
        assertFalse(PinPolicy.isWellFormed("48291a"));
        assertFalse(PinPolicy.isWellFormed(" 48291"));
        assertFalse(PinPolicy.isWellFormed(""));
        assertFalse(PinPolicy.isWellFormed(null));
    }

    @Test
    void rejectsEasyToGuessPins() {
        for (String weak : new String[]{"000000", "111111", "123456", "654321", "012345", "121212", "123123", "987654"}) {
            assertTrue(PinPolicy.isWeak(weak), weak);
            assertThrows(BadRequestException.class, () -> PinPolicy.requireNewPin(weak), weak);
        }
    }

    @Test
    void acceptsOrdinaryPins() {
        for (String ok : new String[]{"482915", "135790", "908172", "120345"}) {
            assertFalse(PinPolicy.isWeak(ok), ok);
            assertEquals(ok, PinPolicy.requireNewPin(ok));
        }
    }

    @Test
    void badShapeIsAClientError() {
        assertThrows(BadRequestException.class, () -> PinPolicy.requireNewPin("12345"));
        assertThrows(BadRequestException.class, () -> PinPolicy.requireNewPin(null));
    }

    @Test
    void cleansNamesAndRoles() {
        assertEquals("Ravi K", PinPolicy.cleanName("  Ravi K "));
        assertThrows(BadRequestException.class, () -> PinPolicy.cleanName("  "));
        assertThrows(BadRequestException.class, () -> PinPolicy.cleanName("x".repeat(PinPolicy.MAX_NAME_LENGTH + 1)));
        assertThrows(BadRequestException.class, () -> PinPolicy.cleanName("bad\nname"));
        assertEquals("manager", PinPolicy.cleanRole(" Manager "));
        assertThrows(BadRequestException.class, () -> PinPolicy.cleanRole("owner"));
        assertThrows(BadRequestException.class, () -> PinPolicy.cleanRole(null));
    }

    @Test
    void whoManagesWhom() {
        assertTrue(PinPolicy.canManage("admin", "admin"));
        assertTrue(PinPolicy.canManage("admin", "manager"));
        assertTrue(PinPolicy.canManage("admin", "staff"));
        assertTrue(PinPolicy.canManage("manager", "staff"));
        assertFalse(PinPolicy.canManage("manager", "manager"));
        assertFalse(PinPolicy.canManage("manager", "admin"));
        assertFalse(PinPolicy.canManage("staff", "staff"));
        assertFalse(PinPolicy.canManage("", "staff"));
        assertFalse(PinPolicy.canManage(null, "staff"));
    }

    @Test
    void highestRoleWins() {
        assertEquals("admin", PinPolicy.highestRole(Set.of("staff", "admin")));
        assertEquals("manager", PinPolicy.highestRole(Set.of("staff", "manager")));
        assertEquals("staff", PinPolicy.highestRole(Set.of("staff")));
        assertEquals("", PinPolicy.highestRole(Set.of("customer")));
    }
}
