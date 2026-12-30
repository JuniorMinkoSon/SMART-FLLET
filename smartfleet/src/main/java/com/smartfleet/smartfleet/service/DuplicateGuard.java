package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.Expense;
import com.smartfleet.smartfleet.entity.ExpenseCategory;
import com.smartfleet.smartfleet.entity.FuelEntry;
import com.smartfleet.smartfleet.entity.Maintenance;
import com.smartfleet.smartfleet.entity.MaintenanceStatus;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.ExpenseRepository;
import com.smartfleet.smartfleet.repository.FuelEntryRepository;
import com.smartfleet.smartfleet.repository.MaintenanceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.Set;

/**
 * Coûts saisis deux fois : même plein, même dépense, ou réparation comptée à la
 * fois à l'atelier et en dépense.
 *
 * <p>Le doublon est signalé, pas interdit : deux péages identiques le même jour,
 * à l'aller et au retour, sont possibles. La saisie passe si elle est confirmée.
 */
@Component
@RequiredArgsConstructor
public class DuplicateGuard {

    public static final String CODE = "POSSIBLE_DUPLICATE";

    /** Écart toléré entre la clôture à l'atelier et la facture de la réparation. */
    static final int WORKSHOP_WINDOW_DAYS = 7;

    private static final Set<ExpenseCategory> REPAIRS = EnumSet.of(ExpenseCategory.REPARATION, ExpenseCategory.PIECES);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final FuelEntryRepository fuelEntryRepository;
    private final ExpenseRepository expenseRepository;
    private final MaintenanceRepository maintenanceRepository;

    public void checkFuel(FuelEntry fuel) {
        fuelEntryRepository.findByMission_Id(fuel.getMission().getId()).stream()
            .filter(f -> fuel.getFuelDate().equals(f.getFuelDate())
                && fuel.getCost().equals(f.getCost())
                && fuel.getQuantity().compareTo(f.getQuantity()) == 0)
            .findFirst()
            .ifPresent(f -> {
                throw duplicate("Ce plein est déjà enregistré : " + f.getQuantity() + " L pour " + f.getCost()
                    + " FCFA le " + f.getFuelDate().format(DAY) + ".");
            });
    }

    public void checkExpense(Expense expense) {
        String reference = Labels.key(expense.getReference());
        for (Expense e : expenseRepository.findAll()) {
            // Un relevé de location couvre une période : son montant n'a pas à être identique.
            if (expense.getCategory() == ExpenseCategory.LOCATION && sameVehicle(e, expense)
                && e.getRentalFrom() != null && !expense.getExpenseDate().isBefore(e.getRentalFrom())
                && !expense.getExpenseDate().isAfter(e.getRentalTo())) {
                throw duplicate("La location de cet engin est déjà enregistrée du " + e.getRentalFrom().format(DAY)
                    + " au " + e.getRentalTo().format(DAY) + ".");
            }
            if (!e.getAmount().equals(expense.getAmount())) {
                continue;
            }
            boolean sameInvoice = !reference.isEmpty() && reference.equals(Labels.key(e.getReference()));
            boolean sameEntry = sameVehicle(e, expense) && e.getCategory() == expense.getCategory()
                && e.getExpenseDate().equals(expense.getExpenseDate());
            if (sameInvoice || sameEntry) {
                throw duplicate("Cette dépense est déjà enregistrée : " + e.getLabel() + ", " + e.getAmount()
                    + " FCFA le " + e.getExpenseDate().format(DAY) + " (" + e.getVehicle().getCode() + ").");
            }
        }
        if (REPAIRS.contains(expense.getCategory())) {
            maintenanceRepository.findByVehicle_IdOrderByCreatedAtDesc(expense.getVehicle().getId()).stream()
                .filter(m -> m.getStatus() == MaintenanceStatus.TERMINEE && m.getCost() != null
                    && m.getCost().longValue() == expense.getAmount()
                    && near(m.getCompletedDate(), expense.getExpenseDate()))
                .findFirst()
                .ifPresent(m -> {
                    throw duplicate("Ce coût est déjà compté à l'atelier : intervention du "
                        + m.getCompletedDate().format(DAY) + ", " + m.getCost() + " FCFA.");
                });
        }
    }

    public void checkWorkshopCost(Maintenance maintenance, long cost) {
        if (cost == 0) {
            return;
        }
        expenseRepository.findByVehicle_Id(maintenance.getVehicle().getId()).stream()
            .filter(e -> REPAIRS.contains(e.getCategory()) && e.getAmount() == cost
                && near(e.getExpenseDate(), LocalDate.now()))
            .findFirst()
            .ifPresent(e -> {
                throw duplicate("Ce coût est déjà saisi en dépense : " + e.getLabel() + ", " + e.getAmount()
                    + " FCFA le " + e.getExpenseDate().format(DAY) + ". Clôturez avec un coût de 0, ou confirmez.");
            });
    }

    private static boolean sameVehicle(Expense a, Expense b) {
        return a.getVehicle().getId().equals(b.getVehicle().getId());
    }

    private static boolean near(LocalDate a, LocalDate b) {
        return a != null && Math.abs(ChronoUnit.DAYS.between(a, b)) <= WORKSHOP_WINDOW_DAYS;
    }

    private static BusinessException duplicate(String message) {
        return new BusinessException(CODE, message, 409);
    }
}
