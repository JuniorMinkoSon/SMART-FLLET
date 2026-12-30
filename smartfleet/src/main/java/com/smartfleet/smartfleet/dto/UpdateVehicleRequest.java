package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.ChargeBearer;
import com.smartfleet.smartfleet.entity.RentalRateUnit;
import com.smartfleet.smartfleet.entity.VehicleOwnership;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

/**
 * Fiche descriptive d'un engin, telle que le gestionnaire la saisit.
 *
 * Ni le statut ni les compteurs n'y figurent. Le statut suit le cycle de vie
 * (affectation, départ, retour, atelier) et les compteurs avancent par les
 * relevés de mission : les modifier à la main effacerait la trace de ce qui a
 * réellement été mesuré sur le terrain.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class UpdateVehicleRequest {

    @NotBlank
    @Size(max = 50)
    private String code;

    @NotBlank
    @Size(max = 100)
    private String type;

    @NotBlank
    @Size(max = 50)
    private String licensePlate;

    /** Désignation d'usage : « Pelle Komatsu 210 » plutôt que « VH-0042 ». */
    @Size(max = 255)
    private String name;

    @Size(max = 100)
    private String brand;

    @Size(max = 100)
    private String model;

    @Min(1950)
    @Max(2100)
    private Integer manufactureYear;

    /** BON, MOYEN ou MAUVAIS ; le libellé affiché est aussi accepté. */
    private String condition;

    /** Site ou chantier d'affectation. */
    @Size(max = 255)
    private String site;

    /** INTERNE par défaut : le cas majoritaire. */
    private VehicleOwnership ownership;

    /** Prestataire propriétaire, requis pour un engin externe. */
    @Size(max = 255)
    private String ownerCompany;

    @Size(max = 100)
    private String contractReference;

    private LocalDate contractStartDate;

    private LocalDate contractEndDate;

    @PositiveOrZero
    private Long rentalRate;

    private RentalRateUnit rentalRateUnit;

    private ChargeBearer fuelPaidBy;

    private ChargeBearer maintenancePaidBy;
}
