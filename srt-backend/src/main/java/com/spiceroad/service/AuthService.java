package com.spiceroad.service;

import com.spiceroad.config.AuthSettings;
import com.spiceroad.model.SRTStaff;
import com.spiceroad.repository.SRTAuthRepository;
import com.spiceroad.security.AuthSession;
import com.spiceroad.security.PinHasher;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.jboss.logging.Logger;

import java.time.Clock;
import java.util.Map;

/** PIN login, session lookup and logout. */
@ApplicationScoped
public class AuthService {

    private static final Logger LOG = Logger.getLogger(AuthService.class);
    private static final int MAX_SOURCE_LENGTH = 64;

    /** What a screen gets back after a successful login. The token is shown once and never stored. */
    public record LoginResult(String token, long expiresAt, String staffId, String name, String role,
                              String stationId, String stationName) {
    }

    @Inject
    SRTAuthRepository repository;

    @Inject
    StationService stationService;

    @Inject
    AuthSettings settings;

    private final Clock clock = Clock.systemUTC();

    /** The pepper, checked on first use so a missing secret fails logins loudly but not the whole API. */
    String pepper() {
        return PinHasher.requirePepper(settings.pinPepper().orElse(null));
    }

    /**
     * Signs in with a PIN. Every failure looks the same to the caller (wrong shape, unknown PIN,
     * inactive account) and counts against the source address. A locked address is refused before
     * the PIN is even looked at.
     */
    public LoginResult login(String pin, String sourceAddress) {
        String source = cleanSource(sourceAddress);
        long now = clock.instant().getEpochSecond();

        LockoutPolicy.State state = repository.getLockout(source);
        long wait = LockoutPolicy.remainingLockSeconds(state, now);
        if (wait > 0) {
            throw tooManyAttempts(wait);
        }

        SRTStaff staff = PinPolicy.isWellFormed(pin)
                ? repository.findByPinKey(PinHasher.lookupKey(pepper(), pin))
                : null;
        if (staff == null || !staff.isActive()) {
            recordFailure(source, now);
            throw new WebApplicationException("Wrong PIN", 401);
        }

        String stationName = null;
        if (staff.getStationId() != null) {
            try {
                stationName = stationService.get(staff.getStationId()).getName();
            } catch (NotFoundException e) {
                LOG.warnf("Account %s is tied to a station that no longer exists", staff.getId());
                throw new ForbiddenException("The station for this PIN no longer exists, ask a manager");
            }
        }

        repository.clearLockout(source);
        String token = PinHasher.newToken();
        long expires = now + settings.sessionHours() * 3600L;
        repository.putSession(PinHasher.tokenKey(token), staff.getId(), now, expires);
        LOG.infof("PIN login: %s (%s)", staff.getId(), staff.getRole());
        return new LoginResult(token, expires, staff.getId(), staff.getName(), staff.getRole(),
                staff.getStationId(), stationName);
    }

    /**
     * The live session behind a token, or null. The account is read again on every call, so a
     * deleted or deactivated account, or a changed role or station, takes effect immediately.
     */
    public AuthSession resolve(String token) {
        if (!PinHasher.isWellFormedToken(token)) {
            return null;
        }
        SRTAuthRepository.SessionRow row = repository.getSession(PinHasher.tokenKey(token));
        if (row == null || row.expiresAt() <= clock.instant().getEpochSecond()) {
            return null;
        }
        SRTStaff staff = repository.getStaff(row.staffId());
        if (staff == null || !staff.isActive()) {
            return null;
        }
        return new AuthSession(staff.getId(), staff.getName(), staff.getRole(), staff.getStationId());
    }

    public void logout(String token) {
        if (PinHasher.isWellFormedToken(token)) {
            repository.deleteSession(PinHasher.tokenKey(token));
        }
    }

    /** Station name for a session, for the screen header; null when the session has no station. */
    public String stationName(String stationId) {
        if (stationId == null) {
            return null;
        }
        try {
            return stationService.get(stationId).getName();
        } catch (NotFoundException e) {
            return null;
        }
    }

    private void recordFailure(String source, long now) {
        LockoutPolicy.State after = repository.addFailure(source, now);
        if (LockoutPolicy.shouldLock(after)) {
            int level = after.level() + 1;
            repository.lock(source, level, now + LockoutPolicy.lockSeconds(level), now);
            LOG.warnf("PIN login locked for source %s (level %d)", source, level);
        }
    }

    private static WebApplicationException tooManyAttempts(long waitSeconds) {
        Response response = Response.status(429)
                .header("Retry-After", Long.toString(waitSeconds))
                .type(MediaType.APPLICATION_JSON)
                .entity(Map.of("message", "Too many wrong PINs, try again later", "retryAfterSeconds", waitSeconds))
                .build();
        return new WebApplicationException("Too many wrong PINs", response);
    }

    private static String cleanSource(String source) {
        if (source == null || source.isBlank()) {
            return "unknown";
        }
        String trimmed = source.trim();
        return trimmed.length() > MAX_SOURCE_LENGTH ? trimmed.substring(0, MAX_SOURCE_LENGTH) : trimmed;
    }
}
