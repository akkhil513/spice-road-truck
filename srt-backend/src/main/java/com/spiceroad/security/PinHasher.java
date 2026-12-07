package com.spiceroad.security;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Hashing for PINs and session tokens. A PIN has only a million values, so it is hashed with a
 * secret key (the pepper) that lives outside the database: a leaked table alone cannot be
 * reversed. Session tokens are random 256-bit values, so a plain SHA-256 is enough for them.
 */
public final class PinHasher {

    public static final int MIN_PEPPER_LENGTH = 32;
    public static final int TOKEN_LENGTH = 43; // 32 random bytes in unpadded base64url

    private static final SecureRandom RANDOM = new SecureRandom();

    private PinHasher() {
    }

    /** The pepper, or an exception if it is missing or too short to be a real secret. */
    public static String requirePepper(String pepper) {
        if (pepper == null || pepper.length() < MIN_PEPPER_LENGTH) {
            throw new IllegalStateException("srt.auth.pin-pepper must be set to at least "
                    + MIN_PEPPER_LENGTH + " characters");
        }
        return pepper;
    }

    /** Keyed lookup hash of a PIN (hex of HMAC-SHA256). Same PIN and pepper always give the same key. */
    public static String lookupKey(String pepper, String pin) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(requirePepper(pepper).getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(pin.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 is not available", e);
        }
    }

    /** Compares two hashes without leaking where they first differ. */
    public static boolean sameKey(String a, String b) {
        if (a == null || b == null) {
            return false;
        }
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    /** A new random session token (43 URL-safe characters). */
    public static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** True if the text has the exact shape of a token we issue; anything else is rejected before a lookup. */
    public static boolean isWellFormedToken(String token) {
        if (token == null || token.length() != TOKEN_LENGTH) {
            return false;
        }
        for (int i = 0; i < token.length(); i++) {
            char c = token.charAt(i);
            boolean ok = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-' || c == '_';
            if (!ok) {
                return false;
            }
        }
        return true;
    }

    /** The key a token is stored under, so the table never holds a usable token. */
    public static String tokenKey(String token) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    /** The token from an {@code Authorization: Bearer <token>} header value, or null. */
    public static String bearerToken(String header) {
        if (header == null || header.length() <= 7 || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return null;
        }
        return header.substring(7).trim();
    }
}
