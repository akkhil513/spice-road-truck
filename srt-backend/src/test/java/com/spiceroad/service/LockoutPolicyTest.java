package com.spiceroad.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LockoutPolicyTest {

    @Test
    void locksAfterFiveFailuresNotBefore() {
        assertFalse(LockoutPolicy.shouldLock(new LockoutPolicy.State(4, 0, 0)));
        assertTrue(LockoutPolicy.shouldLock(new LockoutPolicy.State(5, 0, 0)));
    }

    @Test
    void lockGrowsFiveMinutesThenDoublesUpToAnHour() {
        assertEquals(300, LockoutPolicy.lockSeconds(1));
        assertEquals(600, LockoutPolicy.lockSeconds(2));
        assertEquals(1200, LockoutPolicy.lockSeconds(3));
        assertEquals(2400, LockoutPolicy.lockSeconds(4));
        assertEquals(3600, LockoutPolicy.lockSeconds(5));
        assertEquals(3600, LockoutPolicy.lockSeconds(50));
    }

    @Test
    void remainingTimeCountsDownToZero() {
        LockoutPolicy.State locked = new LockoutPolicy.State(0, 1, 1_000);
        assertEquals(300, LockoutPolicy.remainingLockSeconds(locked, 700));
        assertEquals(0, LockoutPolicy.remainingLockSeconds(locked, 1_000));
        assertEquals(0, LockoutPolicy.remainingLockSeconds(locked, 5_000));
        assertEquals(0, LockoutPolicy.remainingLockSeconds(LockoutPolicy.State.CLEAN, 5_000));
    }
}
