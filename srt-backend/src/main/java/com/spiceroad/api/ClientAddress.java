package com.spiceroad.api;

import com.amazonaws.services.lambda.runtime.events.APIGatewayV2HTTPEvent;
import io.quarkus.vertx.http.runtime.QuarkusHttpHeaders;
import io.vertx.ext.web.RoutingContext;

/** The caller's address as API Gateway saw it. Request headers are never used, they can be forged. */
final class ClientAddress {

    private ClientAddress() {
    }

    static String of(RoutingContext context) {
        if (context != null && context.request().headers() instanceof QuarkusHttpHeaders headers) {
            Object raw = headers.getContextObjects().get(APIGatewayV2HTTPEvent.class);
            if (raw instanceof APIGatewayV2HTTPEvent event
                    && event.getRequestContext() != null
                    && event.getRequestContext().getHttp() != null
                    && event.getRequestContext().getHttp().getSourceIp() != null) {
                return event.getRequestContext().getHttp().getSourceIp();
            }
        }
        return "unknown";
    }
}
