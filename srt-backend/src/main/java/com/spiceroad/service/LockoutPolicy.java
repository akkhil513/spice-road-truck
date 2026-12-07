package com.spiceroad.service;

/**
 * Brute-force protection for PIN login. Failures are counted per source address, never per PIN,
 * so a stranger cannot lock the real staff out by guessing their PIN. After {@value #MAX_FAILURES}
 * misses the address is locked for 5 minutes, then 10, 20, 40 and so on up to one hour.
 */
public final class LockoutPolicy {

    public static final int MAX_FAILURES = 5;
    public static final long BASE_LOCK_SECONDS = 300;
    public static final long MAX_LOCK_SECONDS = 3600;
    /** How long a failure record is kept after the last miss; DynamoDB deletes it after this. */
    public static final long RECORD_TTL_SECONDS = 24 * 3600;

    private LockoutPolicy() {
    }

    /** What is stored for one source address. */
    public record State(int failures, int level, long lockedUntilEpoch) {
        public static final State CLEAN = new State(0, 0, 0);
    }

    /** Seconds left on a lock, or 0 when the address may try again. */
    public static long remainingLockSeconds(State state, long nowEpoch) {
        return Math.max(0, state.lockedUntilEpoch() - nowEpoch);
    }

    /** True once the failure count has reached the limit. */
    public static boolean shouldLock(State state) {
        return state.failures() >= MAX_FAILURES;
    }

    /** Length of the lock for the given level (1 = first lock). */
    public static long lockSeconds(int level) {
        long seconds = BASE_LOCK_SECONDS;
        for (int i = 1; i < level && seconds < MAX_LOCK_SECONDS; i++) {
            seconds *= 2;
        }
        return Math.min(seconds, MAX_LOCK_SECONDS);
    }
}
