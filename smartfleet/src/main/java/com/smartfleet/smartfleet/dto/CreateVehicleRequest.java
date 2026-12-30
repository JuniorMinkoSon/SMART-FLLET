package com.smartfleet.smartfleet.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/**
 * Entrée d'un engin dans le parc : sa fiche, plus les compteurs relevés ce
 * jour-là.
 *
 * Ces compteurs d'entrée ne se saisissent qu'une fois. Pour un engin loué, ce
 * sont eux qui servent de point de départ au décompte de l'usage facturé.
 */
@Data
@EqualsAndHashCode(callSuper = true)
@NoArgsConstructor
public class CreateVehicleRequest extends UpdateVehicleRequest {

    @NotNull
    @PositiveOrZero
    private Integer initialKm;

    /** Facultatif : 0 si l'engin n'a pas de compteur horaire. */
    @PositiveOrZero
    private Integer initialEngineHours;

    @NotNull
    @Min(0)
    @Max(100)
    private Integer fuelLevel;
}
