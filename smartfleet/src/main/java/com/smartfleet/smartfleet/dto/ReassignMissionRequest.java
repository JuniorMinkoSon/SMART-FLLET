package com.smartfleet.smartfleet.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ReassignMissionRequest {
    /** Nouvel engin ; absent, l'engin ne change pas. */
    private String vehicleId;
    /** Nouvel opérateur ; absent, l'opérateur ne change pas. */
    private String driverId;
}
