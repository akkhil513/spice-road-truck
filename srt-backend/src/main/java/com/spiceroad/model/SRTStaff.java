package com.spiceroad.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * One PIN account, stored under {@code pk=STAFF}, {@code sk=<id>}. A person gets one, and so can
 * a shared screen: an account with a {@code stationId} only ever sees that station's tickets.
 * The PIN itself is never stored, only a keyed hash used to find the account.
 */
@Data
@NoArgsConstructor
public class SRTStaff {
    public static final String PK = "STAFF";

    private String id;
    private String name;
    /** admin, manager or staff. */
    private String role;
    /** Set for a station-screen account; null means the account may use every station. */
    private String stationId;
    private boolean active;
    private String createdAt;
    private Integer entityVersion;
    @JsonIgnore
    private String pinKey;
}
