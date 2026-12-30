package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.MaintenancePlanDtos;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.PreventiveMaintenanceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Entretiens programmés selon les compteurs. */
@RestController
@RequestMapping("/api/maintenance-plans")
@RequiredArgsConstructor
public class MaintenancePlanController {

    private final PreventiveMaintenanceService service;
    private final SecurityUtil securityUtil;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public List<MaintenancePlanDtos.Response> list() {
        return service.list();
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<MaintenancePlanDtos.Response> create(@Valid @RequestBody MaintenancePlanDtos.CreateRequest request) {
        return new ResponseEntity<>(service.create(request, securityUtil.getCurrentUserId()), HttpStatus.CREATED);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(id, securityUtil.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }
}
