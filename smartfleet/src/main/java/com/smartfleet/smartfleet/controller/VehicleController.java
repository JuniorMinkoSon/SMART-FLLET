package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.ArchiveVehicleRequest;
import com.smartfleet.smartfleet.dto.CreateVehicleRequest;
import com.smartfleet.smartfleet.dto.UpdateVehicleRequest;
import com.smartfleet.smartfleet.dto.VehicleResponse;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.VehicleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Parc d'engins.
 *
 * Lecture ouverte au conducteur (il doit voir son engin) ; écriture réservée
 * aux rôles de gestion. La suppression définitive est réservée à
 * l'administrateur : elle efface une fiche, le retrait du parc suffit au
 * gestionnaire.
 */
@RestController
@RequestMapping("/api/vehicles")
@RequiredArgsConstructor
public class VehicleController {

    private final VehicleService vehicleService;
    private final SecurityUtil securityUtil;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<VehicleResponse> createVehicle(@Valid @RequestBody CreateVehicleRequest request) {
        VehicleResponse created = vehicleService.createVehicle(request, securityUtil.getCurrentUserId());
        return new ResponseEntity<>(created, HttpStatus.CREATED);
    }

    /**
     * Parc courant. {@code includeArchived=true} y ajoute les engins retirés,
     * pour consulter leur historique.
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR', 'DG')")
    public ResponseEntity<List<VehicleResponse>> getAllVehicles(
        @RequestParam(defaultValue = "false") boolean includeArchived
    ) {
        return ResponseEntity.ok(vehicleService.getAllVehicles(includeArchived));
    }

    @GetMapping("/available")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR', 'DG')")
    public ResponseEntity<List<VehicleResponse>> getAvailableVehicles() {
        return ResponseEntity.ok(vehicleService.getAvailableVehicles());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR', 'DG')")
    public ResponseEntity<VehicleResponse> getVehicle(@PathVariable String id) {
        return ResponseEntity.ok(vehicleService.getVehicle(id));
    }

    /** Met à jour la fiche descriptive. Statut et compteurs n'y sont pas modifiables. */
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<VehicleResponse> updateVehicle(
        @PathVariable String id,
        @Valid @RequestBody UpdateVehicleRequest request
    ) {
        return ResponseEntity.ok(vehicleService.updateVehicle(id, request, securityUtil.getCurrentUserId()));
    }

    /** Retire l'engin du parc en conservant son historique. */
    @PostMapping("/{id}/archive")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<VehicleResponse> archiveVehicle(
        @PathVariable String id,
        @Valid @RequestBody(required = false) ArchiveVehicleRequest request
    ) {
        return ResponseEntity.ok(vehicleService.archiveVehicle(id, request, securityUtil.getCurrentUserId()));
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<VehicleResponse> restoreVehicle(@PathVariable String id) {
        return ResponseEntity.ok(vehicleService.restoreVehicle(id, securityUtil.getCurrentUserId()));
    }

    /** Supprime une fiche sans historique ; 409 sinon, avec l'invitation à la retirer du parc. */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteVehicle(@PathVariable String id) {
        vehicleService.deleteVehicle(id, securityUtil.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }
}
