package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.AuditEventResponse;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.AuditService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Journal d'activite.
 *
 * Les evenements etaient ecrits depuis l'origine mais aucune route ne les
 * relisait : la trace existait sans etre consultable.
 *
 * Deux portees, volontairement distinctes. {@code /me} ne rend que les actions
 * de l'appelant et reste donc ouvert a tous les roles — un conducteur doit
 * pouvoir verifier ce qu'il a declare, sans voir l'activite de ses collegues.
 * La vue complete est reservee a l'ADMIN.
 */
@RestController
@RequestMapping("/api/audit")
@RequiredArgsConstructor
public class AuditController {

    /**
     * Plafond par defaut. Un conducteur consulte ses dernieres actions, pas
     * l'integralite de sa carriere : sans borne, la liste grossit sans fin sur
     * un telephone qui la charge d'un bloc.
     */
    private static final int DEFAULT_LIMIT = 100;

    private final AuditService auditService;
    private final SecurityUtil securityUtil;

    /** Actions de l'utilisateur connecte, de la plus recente a la plus ancienne. */
    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<AuditEventResponse>> myHistory(
        @RequestParam(required = false) Integer limit
    ) {
        String actorId = securityUtil.getCurrentUserId();
        List<AuditEventResponse> events =
            auditService.findByActor(actorId, limit == null ? DEFAULT_LIMIT : limit).stream()
                .map(AuditEventResponse::from)
                .toList();
        return ResponseEntity.ok(events);
    }

    /** Journal complet — supervision. */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<AuditEventResponse>> all() {
        return ResponseEntity.ok(auditService.findAll().stream()
            .map(AuditEventResponse::from)
            .toList());
    }

    /** Deroulement d'une mission — utilise par la fiche mission. */
    @GetMapping("/mission/{missionId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<List<AuditEventResponse>> byMission(@PathVariable String missionId) {
        return ResponseEntity.ok(auditService.findByMission(missionId).stream()
            .map(AuditEventResponse::from)
            .toList());
    }
}
