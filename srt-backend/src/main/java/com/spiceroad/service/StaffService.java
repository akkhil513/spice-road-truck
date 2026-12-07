package com.spiceroad.service;

import com.spiceroad.model.SRTStaff;
import com.spiceroad.repository.SRTAuthRepository;
import com.spiceroad.security.PinHasher;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.Response;
import org.jboss.logging.Logger;

import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;

import static com.spiceroad.config.RoleConstants.STAFF;

/**
 * PIN accounts: people and station screens. Admins manage every account, managers manage staff
 * accounts only, and nobody can delete or demote themselves.
 */
@ApplicationScoped
public class StaffService {

    public static final int CURRENT_ENTITY_VERSION = 1;
    private static final Pattern STAFF_ID = Pattern.compile("staff-\\d{1,6}");
    private static final Logger LOG = Logger.getLogger(StaffService.class);

    /** Who is asking. {@code staffId} is null for a website admin signed in through Cognito. */
    public record Actor(String role, String staffId) {
    }

    /** Request body for create and update. The server owns id, keys, version and the PIN hash. */
    public record StaffRequest(String name, String role, String stationId, String pin, Boolean active) {
    }

    @Inject
    SRTAuthRepository repository;

    @Inject
    AuthService authService;

    @Inject
    StationService stationService;

    public List<SRTStaff> list() {
        return repository.listStaff();
    }

    public SRTStaff create(StaffRequest request, Actor actor) {
        if (request == null) {
            throw new BadRequestException("Account is required");
        }
        String role = PinPolicy.cleanRole(request.role());
        requireCanManage(actor, role);
        String pin = PinPolicy.requireNewPin(request.pin());

        SRTStaff staff = new SRTStaff();
        staff.setId(repository.nextStaffId());
        staff.setName(PinPolicy.cleanName(request.name()));
        staff.setRole(role);
        staff.setStationId(cleanStation(request.stationId(), role));
        staff.setActive(request.active() == null || request.active());
        staff.setCreatedAt(Instant.now().toString());
        staff.setEntityVersion(CURRENT_ENTITY_VERSION);
        staff.setPinKey(PinHasher.lookupKey(authService.pepper(), pin));
        try {
            repository.createStaff(staff);
        } catch (SRTAuthRepository.PinInUseException e) {
            throw pinInUse();
        }
        LOG.infof("Account created: %s (%s) by %s", staff.getId(), role, describe(actor));
        return staff;
    }

    public SRTStaff update(String id, StaffRequest request, Actor actor) {
        if (request == null) {
            throw new BadRequestException("Account is required");
        }
        SRTStaff current = load(id);
        String newRole = PinPolicy.cleanRole(request.role());
        requireCanManage(actor, current.getRole());
        requireCanManage(actor, newRole);
        boolean newActive = request.active() == null ? current.isActive() : request.active();
        if (current.getId().equals(actor.staffId())
                && (!newRole.equals(current.getRole()) || newActive != current.isActive())) {
            throw new ForbiddenException("You cannot change your own role or deactivate yourself");
        }
        current.setName(PinPolicy.cleanName(request.name()));
        current.setRole(newRole);
        current.setStationId(cleanStation(request.stationId(), newRole));
        current.setActive(newActive);
        if (!repository.replaceStaff(current)) {
            throw new NotFoundException("Account not found");
        }
        LOG.infof("Account updated: %s by %s", id, describe(actor));
        return current;
    }

    public void delete(String id, Actor actor) {
        SRTStaff current = load(id);
        requireCanManage(actor, current.getRole());
        if (current.getId().equals(actor.staffId())) {
            throw new ForbiddenException("You cannot delete your own account");
        }
        repository.deleteStaff(current);
        LOG.infof("Account deleted: %s by %s", id, describe(actor));
    }

    /** A manager or admin sets a new PIN for an account (forgotten PIN, new hire). */
    public void resetPin(String id, String newPin, Actor actor) {
        SRTStaff current = load(id);
        requireCanManage(actor, current.getRole());
        moveToPin(current, PinPolicy.requireNewPin(newPin));
        LOG.infof("PIN reset: %s by %s", id, describe(actor));
    }

    /** A person changes their own PIN after proving they know the current one. Station screens cannot. */
    public void changeOwnPin(String staffId, String currentPin, String newPin) {
        SRTStaff current = load(staffId);
        if (current.getStationId() != null) {
            throw new ForbiddenException("A station PIN is changed by a manager");
        }
        String pepper = authService.pepper();
        if (!PinPolicy.isWellFormed(currentPin)
                || !PinHasher.sameKey(PinHasher.lookupKey(pepper, currentPin), current.getPinKey())) {
            throw new ClientErrorException("Current PIN is wrong", Response.Status.FORBIDDEN);
        }
        String cleaned = PinPolicy.requireNewPin(newPin);
        if (cleaned.equals(currentPin)) {
            throw new BadRequestException("New PIN must be different from the current one");
        }
        moveToPin(current, cleaned);
        LOG.infof("PIN changed by the account itself: %s", staffId);
    }

    private void moveToPin(SRTStaff current, String pin) {
        String newKey = PinHasher.lookupKey(authService.pepper(), pin);
        if (PinHasher.sameKey(newKey, current.getPinKey())) {
            throw new BadRequestException("New PIN must be different from the current one");
        }
        try {
            repository.changePin(current.getId(), current.getPinKey(), newKey);
        } catch (SRTAuthRepository.PinInUseException e) {
            throw pinInUse();
        }
    }

    private SRTStaff load(String id) {
        if (id == null || !STAFF_ID.matcher(id).matches()) {
            throw new BadRequestException("Account id is not valid");
        }
        SRTStaff staff = repository.getStaff(id);
        if (staff == null) {
            throw new NotFoundException("Account not found");
        }
        return staff;
    }

    private String cleanStation(String stationId, String role) {
        if (stationId == null || stationId.isBlank()) {
            return null;
        }
        if (!STAFF.equals(role)) {
            throw new BadRequestException("Only staff accounts can be tied to a station");
        }
        return stationService.get(stationId.trim()).getId();
    }

    private static void requireCanManage(Actor actor, String targetRole) {
        if (actor == null || !PinPolicy.canManage(actor.role(), targetRole)) {
            throw new ForbiddenException("You cannot manage " + targetRole + " accounts");
        }
    }

    private static ClientErrorException pinInUse() {
        return new ClientErrorException("That PIN is already in use, choose another", Response.Status.CONFLICT);
    }

    private static String describe(Actor actor) {
        return actor.role() + (actor.staffId() == null ? " (website)" : " " + actor.staffId());
    }
}
