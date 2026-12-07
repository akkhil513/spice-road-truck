package com.spiceroad.security;

/** Who a valid PIN session belongs to, as read fresh from the account on every request. */
public record AuthSession(String staffId, String name, String role, String stationId) {
}
