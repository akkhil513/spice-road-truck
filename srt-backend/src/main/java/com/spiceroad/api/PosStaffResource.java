package com.spiceroad.api;

import com.spiceroad.model.SRTStaff;
import com.spiceroad.service.PinPolicy;
import com.spiceroad.service.StaffService;
import com.spiceroad.service.StaffService.Actor;
import com.spiceroad.service.StaffService.StaffRequest;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.List;

import static com.spiceroad.config.RoleConstants.ADMIN;
import static com.spiceroad.config.RoleConstants.MANAGER;

/** The same account management for a manager or admin signed in on a POS screen with a PIN. */
@Path("/srt/v1/pos/staff")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@RolesAllowed({ADMIN, MANAGER})
public class PosStaffResource {

    /** Body of a PIN reset. */
    public record NewPin(String pin) {
    }

    @Inject
    StaffService staffService;

    @Inject
    SecurityIdentity identity;

    @GET
    public List<SRTStaff> list() {
        return staffService.list();
    }

    @POST
    public Response create(StaffRequest request) {
        return Response.status(Response.Status.CREATED).entity(staffService.create(request, actor())).build();
    }

    @PUT
    @Path("/{id}")
    public SRTStaff update(@PathParam("id") String id, StaffRequest request) {
        return staffService.update(id, request, actor());
    }

    @DELETE
    @Path("/{id}")
    public Response delete(@PathParam("id") String id) {
        staffService.delete(id, actor());
        return Response.noContent().build();
    }

    @PUT
    @Path("/{id}/pin")
    public Response resetPin(@PathParam("id") String id, NewPin body) {
        if (body == null) {
            throw new BadRequestException("pin is required");
        }
        staffService.resetPin(id, body.pin(), actor());
        return Response.noContent().build();
    }

    private Actor actor() {
        return new Actor(PinPolicy.highestRole(identity.getRoles()), identity.getPrincipal().getName());
    }
}
