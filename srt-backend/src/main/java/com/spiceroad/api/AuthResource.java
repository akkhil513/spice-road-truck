package com.spiceroad.api;

import com.spiceroad.security.PinHasher;
import com.spiceroad.security.StationScope;
import com.spiceroad.service.AuthService;
import io.quarkus.security.identity.SecurityIdentity;
import io.vertx.ext.web.RoutingContext;
import jakarta.annotation.security.RolesAllowed;
import jakarta.inject.Inject;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.LinkedHashMap;
import java.util.Map;

import static com.spiceroad.config.RoleConstants.*;

/** PIN login for the in-truck screens. Login is open; everything else needs a PIN session. */
@Path("/srt/v1/auth")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AuthResource {

    public record PinLogin(String pin) {
    }

    @Inject
    AuthService authService;

    @Inject
    SecurityIdentity identity;

    @Inject
    RoutingContext routingContext;

    /** Sign in with a PIN. Returns the session token and who the PIN belongs to. */
    @POST
    @Path("/pin")
    public Response login(PinLogin body) {
        if (body == null) {
            throw new BadRequestException("pin is required");
        }
        return Response.ok(authService.login(body.pin(), ClientAddress.of(routingContext))).build();
    }

    /** Ends this session (the screen's Lock button). */
    @POST
    @Path("/logout")
    @RolesAllowed({ADMIN, MANAGER, STAFF})
    public Response logout(@HeaderParam("Authorization") String authorization) {
        authService.logout(PinHasher.bearerToken(authorization));
        return Response.noContent().build();
    }

    /** Who this session is, so a screen can check it is still signed in after a reload. */
    @GET
    @Path("/me")
    @RolesAllowed({ADMIN, MANAGER, STAFF})
    public Response me() {
        String stationId = identity.getAttribute(StationScope.ATTRIBUTE);
        Map<String, Object> me = new LinkedHashMap<>();
        me.put("staffId", identity.getPrincipal().getName());
        me.put("name", identity.getAttribute("name"));
        me.put("role", identity.getRoles().iterator().next());
        me.put("stationId", stationId);
        me.put("stationName", authService.stationName(stationId));
        return Response.ok(me).build();
    }
}
