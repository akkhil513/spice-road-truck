package com.spiceroad.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * One kitchen station of a restaurant. Stations are data, so each restaurant defines its own:
 * which categories it shows, or everything when {@code showAll} is set. Stored in the single
 * table under {@code pk=STATION}, {@code sk=<id>}.
 */
@Data
@NoArgsConstructor
public class SRTStation {
    @JsonIgnore
    private String pk;
    @JsonIgnore
    private String sk;
    private String id;
    private String name;
    private List<String> categories;
    private boolean showAll;
    private Integer sortOrder;
    private Integer entityVersion;
}
