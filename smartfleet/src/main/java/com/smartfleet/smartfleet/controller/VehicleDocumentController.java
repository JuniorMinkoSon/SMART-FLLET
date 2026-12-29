package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.VehicleDocumentDtos;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.VehicleDocumentService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** Documents administratifs des engins. La direction générale consulte, l'opérateur n'y a pas accès. */
@RestController
@RequestMapping("/api/vehicle-documents")
@RequiredArgsConstructor
public class VehicleDocumentController {

    private final VehicleDocumentService documentService;
    private final SecurityUtil securityUtil;

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<VehicleDocumentDtos.Response> add(
        @Valid @ModelAttribute VehicleDocumentDtos.CreateRequest request,
        @RequestParam(required = false) MultipartFile file
    ) throws IOException {
        VehicleDocumentService.Upload upload = file == null || file.isEmpty() ? null
            : new VehicleDocumentService.Upload(file.getOriginalFilename(), file.getBytes());
        return new ResponseEntity<>(
            documentService.add(request, upload, securityUtil.getCurrentUserId()), HttpStatus.CREATED);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<List<VehicleDocumentDtos.Response>> list(@RequestParam String vehicleId) {
        return ResponseEntity.ok(documentService.list(vehicleId));
    }

    /** Toujours en téléchargement : le navigateur n'exécute rien de ce que contient le fichier. */
    @GetMapping("/{id}/file")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE', 'DG')")
    public ResponseEntity<byte[]> download(@PathVariable String id) {
        VehicleDocumentService.Download file = documentService.download(id);
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(file.type()))
            .header(HttpHeaders.CONTENT_DISPOSITION,
                ContentDisposition.attachment().filename(file.name(), StandardCharsets.UTF_8).build().toString())
            .body(file.content());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        documentService.delete(id, securityUtil.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }
}
