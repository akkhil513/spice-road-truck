package com.spiceroad.config;

import io.smallrye.config.ConfigMapping;
import io.smallrye.config.WithDefault;

import java.util.Optional;

/** PIN login settings. The pepper is a per-environment secret and is never stored in the table. */
@ConfigMapping(prefix = "srt.auth")
public interface AuthSettings {

    /** Secret mixed into every PIN lookup hash; at least 32 characters. Empty until configured. */
    Optional<String> pinPepper();

    /** How long a PIN session lasts before the PIN is needed again. */
    @WithDefault("12")
    int sessionHours();
}
