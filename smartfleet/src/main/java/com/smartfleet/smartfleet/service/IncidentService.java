package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.IncidentDtos;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.IncidentRepository;
import com.smartfleet.smartfleet.repository.MaintenanceRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

/** Incidents : signalés sur le terrain, traités par le chef de projet. */
@Service
@RequiredArgsConstructor
@Transactional
public class IncidentService {

    private final IncidentRepository incidentRepository;
    private final VehicleRepository vehicleRepository;
    private final MissionRepository missionRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final UserRepository userRepository;
    private final MaintenanceService maintenanceService;
    private final AuditService auditService;

    public IncidentDtos.Response report(IncidentDtos.CreateRequest r, String actorId) {
        Vehicle vehicle = vehicleRepository.findById(r.getVehicleId())
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouvé", 404));
        String missionId = Labels.clean(r.getMissionId());
        Mission mission = missionId == null ? null : missionRepository.findById(missionId)
            .orElseThrow(() -> new BusinessException("MISSION_NOT_FOUND", "Mission non trouvée", 404));
        if (mission != null && !mission.getVehicle().getId().equals(vehicle.getId())) {
            throw new BusinessException("VEHICLE_MISMATCH",
                "La mission " + mission.getCode() + " ne porte pas sur l'engin " + vehicle.getCode() + ".", 400);
        }
        // Une panne en cours se signale une fois ; « autre » peut couvrir deux faits distincts.
        incidentRepository.findByVehicle_IdAndStatusNot(vehicle.getId(), IncidentStatus.RESOLU).stream()
            .filter(i -> i.getType() == r.getType() && (r.getType() != IncidentType.AUTRE
                || Labels.key(i.getDescription()).equals(Labels.key(r.getDescription()))))
            .findFirst()
            .ifPresent(i -> {
                throw new BusinessException("INCIDENT_ALREADY_OPEN", "Cet incident est déjà signalé pour l'engin "
                    + vehicle.getCode() + " : « " + i.getDescription() + " ». Il est en cours de traitement.", 409);
            });

        Incident saved = incidentRepository.save(Incident.builder()
            .vehicle(vehicle).mission(mission).type(r.getType()).status(IncidentStatus.SIGNALE)
            .description(r.getDescription().trim()).immobilized(r.isImmobilized())
            .reportedBy(actorId == null ? null : userRepository.findById(actorId).orElse(null))
            .build());
        log(actorId, AuditEventType.INCIDENT_REPORTED, saved, saved.getDescription());
        return IncidentDtos.Response.from(saved);
    }

    /**
     * Envoie l'engin à l'atelier. Une réparation déjà ouverte pour cet engin
     * reçoit l'incident au lieu d'être doublée.
     */
    public IncidentDtos.Response sendToWorkshop(String id, String actorId) {
        Incident incident = open(id);
        String work = "Incident (" + incident.getType().getLabel().toLowerCase() + ") : " + incident.getDescription();
        Vehicle vehicle = incident.getVehicle();
        Maintenance maintenance = maintenanceRepository.findByVehicle_IdAndStatusIn(vehicle.getId(),
                List.of(MaintenanceStatus.PLANIFIEE, MaintenanceStatus.EN_COURS)).stream()
            .filter(m -> m.getType() == MaintenanceType.CORRECTIVE).findFirst().orElse(null);
        if (maintenance == null) {
            maintenance = maintenanceService.schedule(vehicle.getId(), MaintenanceType.CORRECTIVE, work, null, null,
                actorId == null ? null : userRepository.findById(actorId).orElse(null));
        } else {
            maintenance.append(work);
            maintenanceRepository.save(maintenance);
        }
        incident.setMaintenance(maintenance);
        incident.setStatus(IncidentStatus.EN_ATELIER);
        log(actorId, AuditEventType.INCIDENT_SENT_TO_WORKSHOP, incident, incident.getDescription());
        return IncidentDtos.Response.from(incidentRepository.save(incident));
    }

    /** Règle un incident qui n'a pas demandé de réparation. */
    public IncidentDtos.Response resolve(String id, String resolution, String actorId) {
        Incident incident = open(id);
        incident.resolve(resolution.trim());
        log(actorId, AuditEventType.INCIDENT_RESOLVED, incident, incident.getResolution());
        return IncidentDtos.Response.from(incidentRepository.save(incident));
    }

    @Transactional(readOnly = true)
    public List<IncidentDtos.Response> list() {
        return incidentRepository.findAll().stream()
            .sorted(Comparator.comparing((Incident i) -> i.getStatus() == IncidentStatus.RESOLU)
                .thenComparing(Incident::getCreatedAt, Comparator.reverseOrder()))
            .map(IncidentDtos.Response::from).toList();
    }

    @Transactional(readOnly = true)
    public List<IncidentDtos.Response> listReportedBy(String userId) {
        return incidentRepository.findByReportedBy_IdOrderByCreatedAtDesc(userId).stream()
            .map(IncidentDtos.Response::from).toList();
    }

    private Incident open(String id) {
        Incident incident = incidentRepository.findById(id)
            .orElseThrow(() -> new BusinessException("INCIDENT_NOT_FOUND", "Incident introuvable", 404));
        if (incident.getStatus() != IncidentStatus.SIGNALE) {
            throw new BusinessException("INVALID_STATE", incident.getStatus() == IncidentStatus.RESOLU
                ? "Cet incident est déjà réglé."
                : "Cet incident est à l'atelier : il sera réglé à la clôture de l'intervention.", 409);
        }
        return incident;
    }

    private void log(String actorId, AuditEventType event, Incident i, String details) {
        auditService.log(actorId, event, "Vehicle", i.getVehicle().getId(),
            i.getMission() == null ? null : i.getMission().getId(),
            i.getType().getLabel() + " — " + i.getVehicle().getCode() + " : " + details);
    }
}
