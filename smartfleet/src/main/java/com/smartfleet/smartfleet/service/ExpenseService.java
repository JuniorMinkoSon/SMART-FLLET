package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.ExpenseDtos;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.Expense;
import com.smartfleet.smartfleet.entity.Mission;
import com.smartfleet.smartfleet.entity.MissionStatus;
import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.ExpenseRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Dépenses d'exploitation (CDC §5.5) : saisies, rattachées à l'engin et à la
 * mission, consultées par période.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final VehicleRepository vehicleRepository;
    private final MissionRepository missionRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final DuplicateGuard duplicateGuard;

    public Expense record(ExpenseDtos.CreateRequest request, String actorId) {
        Mission mission = Labels.clean(request.getMissionId()) == null ? null
            : missionRepository.findById(request.getMissionId())
                .orElseThrow(() -> new BusinessException("MISSION_NOT_FOUND", "Mission non trouvée", 404));
        Vehicle vehicle = resolveVehicle(Labels.clean(request.getVehicleId()), mission);

        if (mission != null && mission.getStatus() == MissionStatus.ANNULEE) {
            throw new BusinessException("INVALID_STATE",
                "La mission " + mission.getCode() + " est annulée : rattachez la dépense à l'engin.", 409);
        }
        if (request.getDate().isAfter(LocalDate.now())) {
            throw new BusinessException("FUTURE_DATE",
                "La date de la dépense ne peut pas être dans le futur.", 400);
        }

        Expense expense = Expense.builder()
            .vehicle(vehicle)
            .mission(mission)
            .category(request.getCategory())
            .label(request.getLabel().trim())
            .amount(request.getAmount())
            .expenseDate(request.getDate())
            .reference(Labels.clean(request.getReference()))
            .createdBy(actorId == null ? null : userRepository.findById(actorId).orElse(null))
            .build();
        if (!Boolean.TRUE.equals(request.getConfirmDuplicate())) {
            duplicateGuard.checkExpense(expense);
        }
        Expense saved = expenseRepository.save(expense);

        auditService.log(actorId, AuditEventType.EXPENSE_RECORDED, "Expense", saved.getId(),
            mission == null ? null : mission.getId(), describe(saved));
        return saved;
    }

    /**
     * Dépenses filtrées, de la plus récente à la plus ancienne.
     *
     * <p>Le filtrage se fait en mémoire : un parc de quelques dizaines d'engins
     * produit quelques milliers de dépenses par an, et une requête à paramètres
     * facultatifs coûterait plus en lisibilité qu'elle ne ferait gagner.
     */
    @Transactional(readOnly = true)
    public List<Expense> list(String vehicleId, String missionId, LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessException("INVALID_PERIOD",
                "La date de début est postérieure à la date de fin.", 400);
        }
        return expenseRepository.findAll().stream()
            .filter(e -> vehicleId == null || e.getVehicle().getId().equals(vehicleId))
            .filter(e -> missionId == null
                || (e.getMission() != null && e.getMission().getId().equals(missionId)))
            .filter(e -> from == null || !e.getExpenseDate().isBefore(from))
            .filter(e -> to == null || !e.getExpenseDate().isAfter(to))
            .sorted(Comparator.comparing(Expense::getExpenseDate)
                .thenComparing(Expense::getCreatedAt).reversed())
            .toList();
    }

    /**
     * Dépenses saisies par l'opérateur connecté. Celles que le chef de projet
     * a imputées à ses missions (location, pièces) ne le regardent pas.
     */
    @Transactional(readOnly = true)
    public List<Expense> listRecordedBy(String userId) {
        return list(null, null, null, null).stream()
            .filter(e -> e.getCreatedBy() != null && e.getCreatedBy().getId().equals(userId))
            .toList();
    }

    /** Suppression d'une saisie erronée ; le journal garde la trace de ce qui a été retiré. */
    public void delete(String id, String actorId) {
        Expense expense = expenseRepository.findById(id)
            .orElseThrow(() -> new BusinessException("EXPENSE_NOT_FOUND", "Dépense introuvable", 404));
        String missionId = expense.getMission() == null ? null : expense.getMission().getId();
        String details = "Supprimée : " + describe(expense);
        expenseRepository.delete(expense);
        auditService.log(actorId, AuditEventType.EXPENSE_DELETED, "Expense", id, missionId, details);
    }

    /**
     * L'engin d'une dépense de mission est celui de la mission : le laisser
     * choisir à part permettrait d'imputer à un engin le péage d'un autre.
     */
    private Vehicle resolveVehicle(String vehicleId, Mission mission) {
        if (mission != null) {
            if (vehicleId != null && !vehicleId.equals(mission.getVehicle().getId())) {
                throw new BusinessException("VEHICLE_MISMATCH",
                    "La mission " + mission.getCode() + " porte sur l'engin "
                        + mission.getVehicle().getCode() + ", pas sur celui choisi.", 400);
            }
            return mission.getVehicle();
        }
        if (vehicleId == null) {
            throw new BusinessException("VEHICLE_REQUIRED",
                "Choisissez l'engin concerné, ou la mission.", 400);
        }
        return vehicleRepository.findById(vehicleId)
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Véhicule non trouvé", 404));
    }

    private static String describe(Expense e) {
        String amount = NumberFormat.getIntegerInstance(Locale.FRANCE).format(e.getAmount())
            .replace('\u202f', ' ').replace('\u00a0', ' ');
        return e.getLabel() + " — " + amount + " FCFA (" + e.getCategory() + ") sur "
            + e.getVehicle().getCode()
            + (e.getMission() == null ? "" : " / " + e.getMission().getCode());
    }
}
