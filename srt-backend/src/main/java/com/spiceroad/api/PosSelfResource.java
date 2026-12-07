package com.spiceroad.api;

import com.spiceroad.service.StaffService;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import static com.spiceroad.config.RoleConstants.*;

/** What a signed-in person can do to their own account. */
@Path("/srt/v1/pos/me")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@RolesAllowed({ADMIN, MANAGER, STAFF})
public class PosSelfResource {

    public record PinChange(String currentPin, String newPin) {
    }

    @Inject
    StaffService staffService;

    @Inject
    SecurityIdentity identity;

    /** Change my own PIN: needs the current PIN and a new one. */
    @PUT
    @Path("/pin")
    public Response changePin(PinChange body) {
        if (body == null) {
            throw new BadRequestException("currentPin and newPin are required");
        }
        staffService.changeOwnPin(identity.getPrincipal().getName(), body.currentPin(), body.newPin());
        return Response.noContent().build();
    }
}
