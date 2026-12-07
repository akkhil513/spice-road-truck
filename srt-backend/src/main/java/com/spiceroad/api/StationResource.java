package com.spiceroad.api;

import com.spiceroad.model.SRTStation;
import com.spiceroad.service.StationService;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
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

import static com.spiceroad.config.RoleConstants.ADMIN;
import static com.spiceroad.config.RoleConstants.MANAGER;
import static com.spiceroad.config.RoleConstants.STAFF;

/** Kitchen stations. Any signed-in staff can read them; only admins and managers change them. */
@Path("/srt/v1/stations")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class StationResource {

    @Inject
    StationService stationService;

    @GET
    @RolesAllowed({ADMIN, MANAGER, STAFF})
    public Response list() {
        return Response.ok(stationService.list()).build();
    }

    @POST
    @RolesAllowed({ADMIN, MANAGER})
    public Response create(SRTStation station) {
        return Response.status(Response.Status.CREATED).entity(stationService.create(station)).build();
    }

    @PUT
    @Path("/{id}")
    @RolesAllowed({ADMIN, MANAGER})
    public Response update(@PathParam("id") String id, SRTStation station) {
        return Response.ok(stationService.update(id, station)).build();
    }

    @DELETE
    @Path("/{id}")
    @RolesAllowed({ADMIN, MANAGER})
    public Response delete(@PathParam("id") String id) {
        stationService.delete(id);
        return Response.noContent().build();
    }
}
