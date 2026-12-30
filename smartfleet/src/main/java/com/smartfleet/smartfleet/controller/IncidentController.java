package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.IncidentDtos;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.IncidentService;
import com.smartfleet.smartfleet.service.MissionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Incidents. L'opérateur signale sur l'engin de sa mission ; le chef de projet traite. */
@RestController
@RequestMapping("/api/incidents")
@RequiredArgsConstructor
public class IncidentController {

    private final IncidentService incidentService;
    private final MissionService missionService;
    private final SecurityUtil securityUtil;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR')")
    public ResponseEntity<IncidentDtos.Response> report(@Valid @RequestBody IncidentDtos.CreateRequest request) {
        String userId = securityUtil.getCurrentUserId();
        if (securityUtil.hasRole("CONDUCTEUR")) {
            missionService.assertDriverCanInspect(request.getVehicleId(), request.getMissionId(), userId);
        }
        return new ResponseEntity<>(incidentService.report(request, userId), HttpStatus.CREATED);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public List<IncidentDtos.Response> list() {
        return incidentService.list();
    }

    @GetMapping("/me")
    @PreAuthorize("hasRole('CONDUCTEUR')")
    public List<IncidentDtos.Response> mine() {
        return incidentService.listReportedBy(securityUtil.getCurrentUserId());
    }

    @PostMapping("/{id}/workshop")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public IncidentDtos.Response sendToWorkshop(@PathVariable String id) {
        return incidentService.sendToWorkshop(id, securityUtil.getCurrentUserId());
    }

    @PostMapping("/{id}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public IncidentDtos.Response resolve(@PathVariable String id, @Valid @RequestBody IncidentDtos.ResolveRequest request) {
        return incidentService.resolve(id, request.getResolution(), securityUtil.getCurrentUserId());
    }
}
