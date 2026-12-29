package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.ExpenseDtos;
import com.smartfleet.smartfleet.entity.ExpenseCategory;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.ExpenseService;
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

/**
 * Dépenses d'exploitation.
 *
 * <p>Saisies par l'administrateur et le chef de projet, consultées aussi par la
 * direction générale (suivi des coûts, CDC §5.6). L'opérateur saisit ce qu'il
 * paie sur le terrain (péage, lavage…) pour sa mission, et ne relit que ses
 * propres saisies.
 */
@RestController
@RequestMapping("/api/expenses")
@RequiredArgsConstructor
public class ExpenseController {

    private final ExpenseService expenseService;
    private final MissionService missionService;
    private final SecurityUtil securityUtil;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'CONDUCTEUR')")
    public ResponseEntity<ExpenseDtos.Response> record(@Valid @RequestBody ExpenseDtos.CreateRequest request) {
        if (securityUtil.hasRole("CONDUCTEUR")) {
            missionService.assertDriverCanCharge(request.getMissionId(), securityUtil.getCurrentUserId());
            if (request.getCategory() == ExpenseCategory.LOCATION) {
                throw new BusinessException("CATEGORY_NOT_ALLOWED",
                    "La location d'un engin est saisie par le chef de projet.", 403);
            }
        }
        return new ResponseEntity<>(
            ExpenseDtos.Response.from(expenseService.record(request, securityUtil.getCurrentUserId())),
            HttpStatus.CREATED);
    }

    /** Dépenses saisies par l'opérateur connecté. */
    @GetMapping("/me")
    @PreAuthorize("hasRole('CONDUCTEUR')")
    public ResponseEntity<List<ExpenseDtos.Response>> mine() {
        return ResponseEntity.ok(expenseService.listRecordedBy(securityUtil.getCurrentUserId()).stream()
            .map(ExpenseDtos.Response::from).toList());
    }

    /** Filtres facultatifs : engin, mission, période (bornes incluses, format AAAA-MM-JJ). */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<List<ExpenseDtos.Response>> list(
        @RequestParam(required = false) String vehicleId,
        @RequestParam(required = false) String missionId,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return ResponseEntity.ok(expenseService.list(vehicleId, missionId, from, to).stream()
            .map(ExpenseDtos.Response::from).toList());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        expenseService.delete(id, securityUtil.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }
}
