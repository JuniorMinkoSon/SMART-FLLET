package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.CreateFuelEntryRequest;
import com.smartfleet.smartfleet.dto.FuelEntryResponse;
import com.smartfleet.smartfleet.entity.FuelEntry;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.FuelEntryService;
import com.smartfleet.smartfleet.service.MissionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Pleins de carburant.
 *
 * Un plein est toujours rattaché à une mission : c'est elle qui porte le
 * véhicule, le conducteur et la période, donc le seul contexte dans lequel une
 * consommation est imputable. Un plein flottant ne pourrait être rapporté ni à
 * un engin ni à un chantier, et fausserait le coût au kilomètre.
 *
 * Le conducteur saisit ses propres pleins depuis le terrain ; le gestionnaire
 * saisit et consulte ceux de la flotte.
 */
@RestController
@RequestMapping("/api/fuel-entries")
@RequiredArgsConstructor
public class FuelEntryController {

    private final FuelEntryService fuelEntryService;
    private final MissionService missionService;
    private final SecurityUtil securityUtil;

    /**
     * Enregistre un plein sur une mission.
     *
     * Un opérateur ne saisit que sur ses propres missions, tant qu'elles ne sont
     * pas clôturées. Ce contrôle manquait : n'importe quel opérateur pouvait
     * imputer un plein à la mission d'un autre, et son nom n'était pas tracé.
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR')")
    public ResponseEntity<FuelEntryResponse> record(
        @RequestParam String missionId,
        @Valid @RequestBody CreateFuelEntryRequest request
    ) {
        String userId = securityUtil.getCurrentUserId();
        if (securityUtil.hasRole("CONDUCTEUR")) {
            missionService.assertDriverCanCharge(missionId, userId);
        }
        return new ResponseEntity<>(
            toResponse(fuelEntryService.recordFuel(missionId, request, userId)), HttpStatus.CREATED);
    }

    /** Pleins de la flotte, du plus récent au plus ancien. */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<List<FuelEntryResponse>> list(@RequestParam(required = false) String missionId) {
        return ResponseEntity.ok(fuelEntryService.list(missionId).stream()
            .map(FuelEntryController::toResponse).toList());
    }

    /** Pleins des missions de l'opérateur connecté. */
    @GetMapping("/me")
    @PreAuthorize("hasRole('CONDUCTEUR')")
    public ResponseEntity<List<FuelEntryResponse>> mine() {
        return ResponseEntity.ok(fuelEntryService.listForDriver(securityUtil.getCurrentUserId()).stream()
            .map(FuelEntryController::toResponse).toList());
    }

    /** Retire une saisie erronée, qui fausserait les coûts et la consommation. */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        fuelEntryService.delete(id, securityUtil.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }

    /**
     * Le véhicule et le conducteur ne sont pas portés par le plein mais par sa
     * mission : les exposer ici évite à l'appelant de recharger la mission pour
     * savoir quel engin a été ravitaillé.
     */
    private static FuelEntryResponse toResponse(FuelEntry e) {
        var mission = e.getMission();

        FuelEntryResponse r = new FuelEntryResponse();
        r.setId(e.getId());
        r.setMissionId(mission != null ? mission.getId() : null);
        r.setVehicleId(mission != null && mission.getVehicle() != null
            ? mission.getVehicle().getId() : null);
        r.setDriverId(mission != null && mission.getDriver() != null
            ? mission.getDriver().getId() : null);
        r.setQuantity(e.getQuantity());
        r.setCost(e.getCost());
        r.setStation(e.getStation());
        r.setReceiptUrl(e.getReceiptUrl());
        r.setDate(e.getFuelDate());
        r.setKm(e.getKmReading());
        r.setCreatedAt(e.getCreatedAt());
        return r;
    }
}
