package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.ExpenseDtos;
import com.smartfleet.smartfleet.dto.RentalDtos;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.RentalService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/** Location des engins externes. Un relevé s'annule en supprimant sa dépense. */
@RestController
@RequestMapping("/api/rentals")
@RequiredArgsConstructor
public class RentalController {

    private final RentalService rentalService;
    private final SecurityUtil securityUtil;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public List<RentalDtos.Line> preview(
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return rentalService.preview(from, to);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<ExpenseDtos.Response> bill(@Valid @RequestBody RentalDtos.BillRequest request) {
        return new ResponseEntity<>(ExpenseDtos.Response.from(
            rentalService.bill(request, securityUtil.getCurrentUserId())), HttpStatus.CREATED);
    }
}
