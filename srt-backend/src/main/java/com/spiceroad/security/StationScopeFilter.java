package com.spiceroad.security;

import io.quarkus.security.identity.SecurityIdentity;
import jakarta.inject.Inject;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;

import java.io.IOException;

/** Closes every route except the kitchen routes to a session that is tied to one station. */
@Provider
public class StationScopeFilter implements ContainerRequestFilter {

    @Inject
    SecurityIdentity identity;

    @Override
    public void filter(ContainerRequestContext request) throws IOException {
        if (identity == null || identity.isAnonymous()) {
            return;
        }
        Object station = identity.getAttribute(StationScope.ATTRIBUTE);
        if (station != null && !StationScope.isPathAllowed(request.getUriInfo().getPath())) {
            request.abortWith(Response.status(Response.Status.FORBIDDEN)
                    .entity("This screen can only use the kitchen").build());
        }
    }
}
