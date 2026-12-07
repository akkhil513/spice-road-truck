package com.spiceroad.security;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import com.spiceroad.service.AuthService;
import io.quarkus.security.identity.IdentityProviderManager;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.security.identity.request.AuthenticationRequest;
import io.quarkus.security.runtime.QuarkusPrincipal;
import io.quarkus.security.runtime.QuarkusSecurityIdentity;
import io.quarkus.vertx.http.runtime.QuarkusHttpHeaders;
import io.quarkus.vertx.http.runtime.security.ChallengeData;
import io.quarkus.vertx.http.runtime.security.HttpAuthenticationMechanism;
import io.quarkus.vertx.http.runtime.security.HttpCredentialTransport;
import io.smallrye.mutiny.Uni;
import io.smallrye.mutiny.infrastructure.Infrastructure;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.jboss.logging.Logger;

import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Builds the SecurityIdentity for a request, from one of two sources:
 * <ol>
 *   <li>the claims API Gateway's JWT authorizer verified (website admins, Cognito). Only claims
 *       inside the Lambda event are trusted for this;</li>
 *   <li>a PIN session token in {@code Authorization: Bearer}, but only when the request carries
 *       no verified claims. The token is looked up in the table on every request, so it is only
 *       as good as the session it names.</li>
 * </ol>
 */
@ApplicationScoped
public class LambdaClaimsAuthMechanism implements HttpAuthenticationMechanism {

    private static final Logger LOG = Logger.getLogger(LambdaClaimsAuthMechanism.class);
    private static final String GROUPS_CLAIM = "cognito:groups";
    private static final Pattern GROUP = Pattern.compile("[^\\[\\],\\s]+");

    @Inject
    AuthService authService;

    @Override
    public Uni<SecurityIdentity> authenticate(RoutingContext context, IdentityProviderManager idp) {
        SecurityIdentity fromClaims = identityFromClaims(context);
        if (fromClaims != null) {
            return Uni.createFrom().item(fromClaims);
        }
        String token = PinHasher.bearerToken(context.request().getHeader("Authorization"));
        if (!PinHasher.isWellFormedToken(token)) {
            return Uni.createFrom().nullItem();
        }
        // The session lookup is a blocking DynamoDB call, so it runs on a worker thread.
        return Uni.createFrom().item(() -> lookupSession(token))
                .runSubscriptionOn(Infrastructure.getDefaultWorkerPool());
    }

    private SecurityIdentity lookupSession(String token) {
        try {
            AuthSession session = authService.resolve(token);
            if (session == null) {
                return null;
            }
            QuarkusSecurityIdentity.Builder builder = QuarkusSecurityIdentity.builder()
                    .setPrincipal(new QuarkusPrincipal(session.staffId()))
                    .addRole(session.role())
                    .addAttribute("name", session.name());
            if (session.stationId() != null) {
                builder.addAttribute(StationScope.ATTRIBUTE, session.stationId());
            }
            return builder.build();
        } catch (RuntimeException e) {
            // A table error must never let a request through; it is treated as not signed in.
            LOG.error("Could not check the PIN session", e);
            return null;
        }
    }

    private static SecurityIdentity identityFromClaims(RoutingContext context) {
        if (!(context.request().headers() instanceof QuarkusHttpHeaders headers)) {
            return null;
        }
        Object raw = headers.getContextObjects().get(APIGatewayV2HTTPEvent.class);
        if (!(raw instanceof APIGatewayV2HTTPEvent event)
                || event.getRequestContext() == null
                || event.getRequestContext().getAuthorizer() == null
                || event.getRequestContext().getAuthorizer().getJwt() == null
                || event.getRequestContext().getAuthorizer().getJwt().getClaims() == null) {
            return null;
        }
        Map<String, String> claims = event.getRequestContext().getAuthorizer().getJwt().getClaims();
        String user = claims.getOrDefault("cognito:username", claims.get("sub"));
        if (user == null) {
            return null;
        }
        QuarkusSecurityIdentity.Builder builder = QuarkusSecurityIdentity.builder()
                .setPrincipal(new QuarkusPrincipal(user));
        String groups = claims.get(GROUPS_CLAIM);
        if (groups != null) {
            Matcher m = GROUP.matcher(groups);
            while (m.find()) {
                builder.addRole(m.group());
            }
        }
        return builder.build();
    }

    @Override
    public Uni<ChallengeData> getChallenge(RoutingContext context) {
        return Uni.createFrom().item(new ChallengeData(401, null, null));
    }

    @Override
    public Set<Class<? extends AuthenticationRequest>> getCredentialTypes() {
        return Set.of();
    }

    @Override
    public HttpCredentialTransport getCredentialTransport() {
        return null;
    }
}
