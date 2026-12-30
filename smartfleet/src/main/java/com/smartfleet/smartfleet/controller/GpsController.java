package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.GpsDtos;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.GpsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

/** Suivi GPS. Les opérateurs n'y ont pas accès. */
@RestController
@RequestMapping("/api/gps")
@RequiredArgsConstructor
public class GpsController {

    private final GpsService gpsService;
    private final SecurityUtil securityUtil;

    /** Appelée par Traccar, sans session : le jeton partagé fait foi (voir SecurityConfig). */
    @PostMapping("/positions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void receive(@RequestHeader(value = "X-Gps-Token", required = false) String token,
                        @RequestBody GpsDtos.Report report) {
        gpsService.receive(token, report);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public GpsDtos.Overview overview() {
        return gpsService.overview();
    }

    @GetMapping("/trackers/{vehicleId}/day")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public GpsDtos.Day day(@PathVariable String vehicleId,
                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return gpsService.day(vehicleId, date);
    }

    @PutMapping("/trackers/{vehicleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public GpsDtos.Tracker link(@PathVariable String vehicleId, @Valid @RequestBody GpsDtos.LinkRequest request) {
        return gpsService.link(vehicleId, request, securityUtil.getCurrentUserId());
    }

    @DeleteMapping("/trackers/{vehicleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unlink(@PathVariable String vehicleId) {
        gpsService.unlink(vehicleId, securityUtil.getCurrentUserId());
    }
}
