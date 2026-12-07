package com.spiceroad.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PinHasherTest {

    private static final String PEPPER = "test-pepper-test-pepper-test-pepper-1234";
    private static final String OTHER = "other-pepper-other-pepper-other-pepper-99";

    @Test
    void sameInputsGiveTheSameKeyAndNeverTheRawPin() {
        String key = PinHasher.lookupKey(PEPPER, "482915");
        assertEquals(key, PinHasher.lookupKey(PEPPER, "482915"));
        assertEquals(64, key.length());
        assertFalse(key.contains("482915"));
    }

    @Test
    void keyDependsOnBothPinAndPepper() {
        assertNotEquals(PinHasher.lookupKey(PEPPER, "482915"), PinHasher.lookupKey(PEPPER, "482916"));
        assertNotEquals(PinHasher.lookupKey(PEPPER, "482915"), PinHasher.lookupKey(OTHER, "482915"));
    }

    @Test
    void refusesAMissingOrShortPepper() {
        assertThrows(IllegalStateException.class, () -> PinHasher.lookupKey(null, "482915"));
        assertThrows(IllegalStateException.class, () -> PinHasher.lookupKey("short", "482915"));
        assertThrows(IllegalStateException.class, () -> PinHasher.requirePepper(""));
    }

    @Test
    void comparesKeysSafely() {
        String key = PinHasher.lookupKey(PEPPER, "482915");
        assertTrue(PinHasher.sameKey(key, PinHasher.lookupKey(PEPPER, "482915")));
        assertFalse(PinHasher.sameKey(key, PinHasher.lookupKey(PEPPER, "000001")));
        assertFalse(PinHasher.sameKey(key, null));
    }

    @Test
    void tokensAreRandomWellFormedAndStoredOnlyAsAHash() {
        String a = PinHasher.newToken();
        String b = PinHasher.newToken();
        assertNotEquals(a, b);
        assertEquals(PinHasher.TOKEN_LENGTH, a.length());
        assertTrue(PinHasher.isWellFormedToken(a));
        String key = PinHasher.tokenKey(a);
        assertEquals(64, key.length());
        assertNotEquals(a, key);
        assertEquals(key, PinHasher.tokenKey(a));
    }

    @Test
    void rejectsMalformedTokens() {
        assertFalse(PinHasher.isWellFormedToken(null));
        assertFalse(PinHasher.isWellFormedToken(""));
        assertFalse(PinHasher.isWellFormedToken("a".repeat(42)));
        assertFalse(PinHasher.isWellFormedToken("a".repeat(44)));
        assertFalse(PinHasher.isWellFormedToken("a".repeat(42) + "="));
        assertFalse(PinHasher.isWellFormedToken("a".repeat(42) + " "));
        // a Cognito JWT is far longer and has dots, so it never reaches a table lookup
        assertFalse(PinHasher.isWellFormedToken("eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln"));
    }

    @Test
    void readsTheBearerToken() {
        assertEquals("abc", PinHasher.bearerToken("Bearer abc"));
        assertEquals("abc", PinHasher.bearerToken("bearer  abc "));
        assertNull(PinHasher.bearerToken("Basic abc"));
        assertNull(PinHasher.bearerToken("Bearer"));
        assertNull(PinHasher.bearerToken(null));
    }
}
