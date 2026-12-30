package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.AvailabilityResponse;
import com.smartfleet.smartfleet.dto.CancelMissionRequest;
import com.smartfleet.smartfleet.dto.CreateMissionRequest;
import com.smartfleet.smartfleet.dto.MissionResponse;
import com.smartfleet.smartfleet.dto.ReassignMissionRequest;
import com.smartfleet.smartfleet.dto.ReturnMissionRequest;
import com.smartfleet.smartfleet.dto.StartMissionRequest;
import com.smartfleet.smartfleet.dto.ValidateMissionRequest;
import com.smartfleet.smartfleet.entity.Mission;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.MissionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/missions")
@RequiredArgsConstructor
public class MissionController {

    private final MissionService missionService;
    private final SecurityUtil securityUtil;

    /**
     * Creation reelle d'une mission. Le controle anti-overbooking est fait dans
     * le service : un appel HTTP direct ne peut pas le contourner.
     */
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<MissionResponse> createMission(@Valid @RequestBody CreateMissionRequest request) {
        Mission mission = missionService.createMission(
            request.getVehicleId(),
            request.getDriverId(),
            request.startAt(),
            request.endAt(),
            request.getSite(),
            request.getClient(),
            request.getBudget(),
            securityUtil.getCurrentUserId());
        return new ResponseEntity<>(MissionResponse.from(mission), HttpStatus.CREATED);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<List<MissionResponse>> getAllMissions() {
        return ResponseEntity.ok(missionService.getAllMissions().stream()
            .map(MissionResponse::from).toList());
    }

    /**
     * Engins et opérateurs libres sur une période, avec la raison de chaque
     * indisponibilité : l'assistant de création s'y fie au lieu de l'état du jour.
     */
    @GetMapping("/availability")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<AvailabilityResponse> availability(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end) {
        return ResponseEntity.ok(missionService.availability(start, end));
    }

    /** Missions du conducteur connecte (ecran mobile operateur). */
    @GetMapping("/me")
    @PreAuthorize("hasRole('CONDUCTEUR')")
    public ResponseEntity<List<MissionResponse>> getMyMissions() {
        return ResponseEntity.ok(missionService.getDriverMissions(securityUtil.getCurrentUserId()).stream()
            .map(MissionResponse::from).toList());
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<MissionResponse> getMission(@PathVariable String id) {
        // Un conducteur ne lit que ses propres missions : site, client et budget
        // de celles des autres ne le regardent pas.
        if (securityUtil.hasRole("CONDUCTEUR")) {
            missionService.assertAssignedToDriver(id, securityUtil.getCurrentUserId());
        }
        return missionService.getMissionById(id)
            .map(MissionResponse::from)
            .map(ResponseEntity::ok)
            .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/assign-driver/{driverId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<MissionResponse> assignDriver(@PathVariable String id,
                                                        @PathVariable String driverId) {
        Mission mission = missionService.assignDriver(id, driverId, securityUtil.getCurrentUserId());
        return ResponseEntity.ok(MissionResponse.from(mission));
    }

    /** Change l'engin, l'opérateur, ou les deux, avant le départ. Un champ absent garde l'actuel. */
    @PostMapping("/{id}/reassign")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<MissionResponse> reassign(@PathVariable String id,
                                                    @Valid @RequestBody ReassignMissionRequest body) {
        return ResponseEntity.ok(MissionResponse.from(missionService.reassign(
            id, body.getVehicleId(), body.getDriverId(), securityUtil.getCurrentUserId())));
    }

    /** Annule une mission pas encore partie ; le motif est obligatoire. */
    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<MissionResponse> cancel(@PathVariable String id,
                                                  @Valid @RequestBody CancelMissionRequest body) {
        return ResponseEntity.ok(MissionResponse.from(missionService.cancelMission(
            id, body.getReason(), securityUtil.getCurrentUserId())));
    }

    @PostMapping("/{id}/start")
    @PreAuthorize("hasRole('CONDUCTEUR')")
    public ResponseEntity<MissionResponse> startMission(@PathVariable String id,
                                                        @Valid @RequestBody StartMissionRequest body) {
        String userId = securityUtil.getCurrentUserId();
        missionService.assertAssignedToDriver(id, userId);
        MissionService.DepartureResult result = missionService.startMission(id, body, userId);
        if (result.blocked()) {
            // Levée ici, après la transaction du service : le contrôle et
            // l'immobilisation sont déjà enregistrés, seul le départ est refusé.
            throw new BusinessException("DEPARTURE_BLOCKED", result.reason(), 409);
        }
        return ResponseEntity.ok(MissionResponse.from(result.mission()));
    }

    @PostMapping("/{id}/return")
    @PreAuthorize("hasRole('CONDUCTEUR')")
    public ResponseEntity<MissionResponse> returnMission(@PathVariable String id,
                                                         @Valid @RequestBody ReturnMissionRequest body) {
        String userId = securityUtil.getCurrentUserId();
        missionService.assertAssignedToDriver(id, userId);
        Mission mission = missionService.endMission(id, body, userId);
        return ResponseEntity.ok(MissionResponse.from(mission));
    }

    @PostMapping("/{id}/validate")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<MissionResponse> validateReturn(@PathVariable String id,
                                                          @Valid @RequestBody(required = false) ValidateMissionRequest body) {
        boolean conform = body == null || body.getIsConform() == null || body.getIsConform();
        String reason = body == null ? null : body.getReason();
        Mission mission = missionService.validateReturn(id, conform, reason, securityUtil.getCurrentUserId());
        return ResponseEntity.ok(MissionResponse.from(mission));
    }
}
