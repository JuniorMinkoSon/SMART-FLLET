package com.smartfleet.smartfleet.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class FuelEntryResponse {
    private String id;
    private String missionId;
    /** Engin ravitaillé : celui de la mission. L'interface en a besoin pour
     *  imputer le carburant à l'engin (fiche, filtre par engin, coûts). */
    private String vehicleId;
    private String driverId;
    private Double quantity;
    private Integer cost;
    private String station;
    private String receiptUrl;
    private LocalDate date;
    private Integer km;
    private LocalDateTime createdAt;
}
