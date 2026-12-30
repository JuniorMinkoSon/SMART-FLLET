package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.MaintenancePlanDtos;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.Maintenance;
import com.smartfleet.smartfleet.entity.MaintenancePlan;
import com.smartfleet.smartfleet.entity.MaintenanceStatus;
import com.smartfleet.smartfleet.entity.MaintenanceType;
import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.MaintenancePlanRepository;
import com.smartfleet.smartfleet.repository.MaintenanceRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

/**
 * Entretiens programmés : l'intervention s'ouvre seule quand un compteur atteint
 * l'échéance, une seule à la fois par entretien.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class PreventiveMaintenanceService {

    private final MaintenancePlanRepository planRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final VehicleRepository vehicleRepository;
    private final AuditService auditService;

    public MaintenancePlanDtos.Response create(MaintenancePlanDtos.CreateRequest r, String actorId) {
        Vehicle vehicle = vehicleRepository.findById(r.getVehicleId())
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouvé", 404));
        if (r.getEveryKm() == null && r.getEveryHours() == null) {
            throw new BusinessException("INTERVAL_REQUIRED",
                "Indiquez un intervalle en kilomètres, en heures moteur, ou les deux.", 400);
        }
        if (planRepository.findByVehicle_Id(vehicle.getId()).stream()
            .anyMatch(p -> Labels.key(p.getLabel()).equals(Labels.key(r.getLabel())))) {
            throw new BusinessException("PLAN_EXISTS",
                "L'entretien « " + r.getLabel().trim() + " » est déjà programmé pour l'engin "
                    + vehicle.getCode() + ".", 409);
        }
        int lastKm = r.getLastKm() == null ? vehicle.getCurrentKm() : r.getLastKm();
        int lastHours = r.getLastHours() == null ? vehicle.getEngineHours() : r.getLastHours();
        if (lastKm > vehicle.getCurrentKm() || lastHours > vehicle.getEngineHours()) {
            throw new BusinessException("INVALID_COUNTER",
                "Le dernier entretien ne peut pas dépasser les compteurs actuels de l'engin ("
                    + vehicle.getCurrentKm() + " km, " + vehicle.getEngineHours() + " h).", 400);
        }
        MaintenancePlan plan = planRepository.save(MaintenancePlan.builder()
            .vehicle(vehicle).label(Labels.clean(r.getLabel()))
            .everyKm(r.getEveryKm()).everyHours(r.getEveryHours())
            .lastKm(lastKm).lastHours(lastHours).build());
        auditService.log(actorId, AuditEventType.MAINTENANCE_PLAN_ADDED, "Vehicle", vehicle.getId(),
            plan.getLabel() + " — " + vehicle.getCode());
        openDue(vehicle, actorId);
        return MaintenancePlanDtos.Response.from(plan, openFor(plan));
    }

    @Transactional(readOnly = true)
    public List<MaintenancePlanDtos.Response> list() {
        return planRepository.findAll().stream()
            .filter(p -> !p.getVehicle().isArchived())
            .sorted(Comparator.comparing((MaintenancePlan p) -> p.isDue() ? 0 : p.isSoon() ? 1 : 2)
                .thenComparing(p -> p.getVehicle().getCode()).thenComparing(MaintenancePlan::getLabel))
            .map(p -> MaintenancePlanDtos.Response.from(p, openFor(p)))
            .toList();
    }

    /** Les interventions déjà faites restent dans l'historique de l'engin. */
    public void delete(String id, String actorId) {
        MaintenancePlan plan = planRepository.findById(id)
            .orElseThrow(() -> new BusinessException("PLAN_NOT_FOUND", "Entretien programmé introuvable", 404));
        for (Maintenance m : maintenanceRepository.findByPlan_Id(id)) {
            if (m.getStatus() == MaintenanceStatus.PLANIFIEE) {
                m.setStatus(MaintenanceStatus.ANNULEE);
            }
            m.setPlan(null);
            maintenanceRepository.save(m);
        }
        planRepository.delete(plan);
        auditService.log(actorId, AuditEventType.MAINTENANCE_PLAN_DELETED, "Vehicle", plan.getVehicle().getId(),
            plan.getLabel() + " — " + plan.getVehicle().getCode());
    }

    /**
     * Ouvre l'intervention de chaque entretien échu de l'engin. Annulée, elle
     * sera reproposée au prochain retour de mission, l'échéance étant toujours
     * dépassée.
     */
    public void openDue(Vehicle vehicle, String actorId) {
        for (MaintenancePlan plan : planRepository.findByVehicle_Id(vehicle.getId())) {
            if (!plan.isDue() || openFor(plan)) {
                continue;
            }
            maintenanceRepository.save(Maintenance.builder()
                .vehicle(vehicle).plan(plan)
                .type(MaintenanceType.PREVENTIVE).status(MaintenanceStatus.PLANIFIEE)
                .description("Entretien programmé : " + plan.getLabel())
                .scheduledDate(LocalDate.now())
                .kmReading(vehicle.getCurrentKm())
                .build());
        }
    }

    private boolean openFor(MaintenancePlan plan) {
        return maintenanceRepository.findByPlan_Id(plan.getId()).stream()
            .anyMatch(m -> m.getStatus() == MaintenanceStatus.PLANIFIEE || m.getStatus() == MaintenanceStatus.EN_COURS);
    }
}
