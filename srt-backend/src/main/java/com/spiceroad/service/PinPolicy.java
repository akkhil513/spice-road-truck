package com.spiceroad.service;

import jakarta.ws.rs.BadRequestException;

import java.util.Set;

import static com.spiceroad.config.RoleConstants.ADMIN;
import static com.spiceroad.config.RoleConstants.MANAGER;
import static com.spiceroad.config.RoleConstants.STAFF;

/** Rules for PINs, account names and who may manage whom. Pure logic, no database access. */
public final class PinPolicy {

    public static final int PIN_LENGTH = 6;
    public static final int MAX_NAME_LENGTH = 40;

    private PinPolicy() {
    }

    /** Six digits, nothing else. Used on login so a wrong shape is answered like any wrong PIN. */
    public static boolean isWellFormed(String pin) {
        if (pin == null || pin.length() != PIN_LENGTH) {
            return false;
        }
        for (int i = 0; i < pin.length(); i++) {
            if (pin.charAt(i) < '0' || pin.charAt(i) > '9') {
                return false;
            }
        }
        return true;
    }

    /** True for PINs that are too easy to guess: one digit repeated, runs like 123456, repeats like 121212 or 123123. */
    public static boolean isWeak(String pin) {
        boolean ascending = true;
        boolean descending = true;
        for (int i = 1; i < pin.length(); i++) {
            int step = pin.charAt(i) - pin.charAt(i - 1);
            ascending &= step == 1;
            descending &= step == -1;
        }
        return ascending || descending || repeatsEvery(pin, 1) || repeatsEvery(pin, 2) || repeatsEvery(pin, 3);
    }

    private static boolean repeatsEvery(String pin, int period) {
        for (int i = period; i < pin.length(); i++) {
            if (pin.charAt(i) != pin.charAt(i - period)) {
                return false;
            }
        }
        return true;
    }

    /** The PIN, or a 400 saying why it cannot be used (the PIN itself is never echoed). */
    public static String requireNewPin(String pin) {
        if (!isWellFormed(pin)) {
            throw new BadRequestException("PIN must be exactly " + PIN_LENGTH + " digits");
        }
        if (isWeak(pin)) {
            throw new BadRequestException("PIN is too easy to guess, choose another");
        }
        return pin;
    }

    /** Trimmed name of 1 to {@value #MAX_NAME_LENGTH} characters, without control characters. */
    public static String cleanName(String name) {
        String cleaned = name == null ? "" : name.trim();
        if (cleaned.isEmpty() || cleaned.length() > MAX_NAME_LENGTH) {
            throw new BadRequestException("Name must be 1 to " + MAX_NAME_LENGTH + " characters");
        }
        if (cleaned.chars().anyMatch(Character::isISOControl)) {
            throw new BadRequestException("Name has invalid characters");
        }
        return cleaned;
    }

    /** One of admin, manager, staff (any case), or a 400. */
    public static String cleanRole(String role) {
        String cleaned = role == null ? "" : role.trim().toLowerCase();
        if (!Set.of(ADMIN, MANAGER, STAFF).contains(cleaned)) {
            throw new BadRequestException("Role must be admin, manager or staff");
        }
        return cleaned;
    }

    /** The strongest of the given roles ("" if none): admin, then manager, then staff. */
    public static String highestRole(Set<String> roles) {
        if (roles.contains(ADMIN)) {
            return ADMIN;
        }
        if (roles.contains(MANAGER)) {
            return MANAGER;
        }
        return roles.contains(STAFF) ? STAFF : "";
    }

    /** Admins manage every account; managers manage staff accounts only; staff manage none. */
    public static boolean canManage(String actorRole, String targetRole) {
        if (ADMIN.equals(actorRole)) {
            return true;
        }
        return MANAGER.equals(actorRole) && STAFF.equals(targetRole);
    }
}
