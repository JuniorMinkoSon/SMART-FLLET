package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.RentalDtos;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.AuditEventRepository;
import com.smartfleet.smartfleet.repository.ExpenseRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Location des engins externes, calculée sur leur usage réel (CDC §6).
 *
 * <p>Un relevé validé est une dépense « Location » qui porte sa période : le
 * coût entre dans les rapports par le circuit existant, une seule fois, et deux
 * relevés d'un même engin ne peuvent pas se chevaucher.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class RentalService {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /** Sortie d'un engin, du départ au retour. */
    record Outing(LocalDate start, LocalDate end, Integer hours) {
    }

    private final VehicleRepository vehicleRepository;
    private final MissionRepository missionRepository;
    private final AuditEventRepository auditEventRepository;
    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<RentalDtos.Line> preview(LocalDate from, LocalDate to) {
        assertPeriod(from, to);
        Map<String, List<Outing>> outings = outings();
        return vehicleRepository.findAll().stream()
            .filter(v -> v.getOwnership() == VehicleOwnership.EXTERNE)
            .filter(v -> !v.isArchived() || !v.getArchivedAt().toLocalDate().isBefore(from))
            .sorted(Comparator.comparing(Vehicle::getCode))
            .map(v -> line(v, outings.getOrDefault(v.getId(), List.of()), from, to))
            .toList();
    }

    /** Enregistre la location de la période en dépense de l'engin. */
    public Expense bill(RentalDtos.BillRequest r, String actorId) {
        assertPeriod(r.getFrom(), r.getTo());
        if (!r.getTo().isBefore(LocalDate.now())) {
            throw new BusinessException("FUTURE_DATE",
                "La période n'est pas terminée : l'usage de l'engin peut encore changer.", 400);
        }
        Vehicle vehicle = vehicleRepository.findById(r.getVehicleId())
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin non trouvé", 404));
        if (vehicle.getOwnership() != VehicleOwnership.EXTERNE) {
            throw new BusinessException("NOT_RENTED", "L'engin " + vehicle.getCode() + " n'est pas loué.", 400);
        }
        if (vehicle.getRentalRate() == null) {
            throw new BusinessException("RATE_REQUIRED",
                "Renseignez le tarif de location sur la fiche de l'engin " + vehicle.getCode() + ".", 400);
        }
        for (Expense e : expenseRepository.findByVehicle_Id(vehicle.getId())) {
            if (e.getCategory() != ExpenseCategory.LOCATION) {
                continue;
            }
            if (overlaps(e, r.getFrom(), r.getTo())) {
                throw new BusinessException("RENTAL_ALREADY_BILLED", "La location de l'engin " + vehicle.getCode()
                    + " est déjà enregistrée du " + e.getRentalFrom().format(DAY) + " au "
                    + e.getRentalTo().format(DAY) + ".", 409);
            }
            if (!r.isConfirmDuplicate() && e.getRentalFrom() == null
                && !e.getExpenseDate().isBefore(r.getFrom()) && !e.getExpenseDate().isAfter(r.getTo())) {
                throw new BusinessException(DuplicateGuard.CODE, "Une location est déjà saisie à la main pour cet engin : "
                    + e.getLabel() + ", " + e.getAmount() + " FCFA le " + e.getExpenseDate().format(DAY) + ".", 409);
            }
        }
        RentalDtos.Line line = line(vehicle, outings().getOrDefault(vehicle.getId(), List.of()), r.getFrom(), r.getTo());
        if (line.getAmount() == 0) {
            throw new BusinessException("NOTHING_TO_BILL",
                "L'engin " + vehicle.getCode() + " n'a pas travaillé sur cette période.", 400);
        }
        Expense saved = expenseRepository.save(Expense.builder()
            .vehicle(vehicle)
            .category(ExpenseCategory.LOCATION)
            .label("Location " + vehicle.getOwnerCompany() + " du " + r.getFrom().format(DAY) + " au "
                + r.getTo().format(DAY) + " : " + line.getQuantity()
                + (vehicle.getRentalRateUnit() == RentalRateUnit.JOUR ? " j" : " h"))
            .amount(line.getAmount())
            .expenseDate(r.getTo())
            .reference(vehicle.getContractReference())
            .rentalFrom(r.getFrom()).rentalTo(r.getTo()).rentalQuantity(line.getQuantity())
            .createdBy(actorId == null ? null : userRepository.findById(actorId).orElse(null))
            .build());
        auditService.log(actorId, AuditEventType.EXPENSE_RECORDED, "Expense", saved.getId(),
            saved.getLabel() + " — " + saved.getAmount() + " FCFA sur " + vehicle.getCode());
        return saved;
    }

    private RentalDtos.Line line(Vehicle v, List<Outing> outings, LocalDate from, LocalDate to) {
        int quantity = v.getRentalRateUnit() == RentalRateUnit.HEURE
            ? hoursUsed(outings, from, to) : daysUsed(outings, from, to);
        List<Expense> statements = expenseRepository.findByVehicle_Id(v.getId()).stream()
            .filter(e -> overlaps(e, from, to)).toList();
        return RentalDtos.Line.builder()
            .vehicleId(v.getId()).vehicleCode(v.getCode()).vehicleType(v.getType())
            .provider(v.getOwnerCompany()).contractReference(v.getContractReference())
            .unit(v.getRentalRateUnit() == null ? null : v.getRentalRateUnit().name())
            .rate(v.getRentalRate())
            .quantity(quantity)
            .amount(v.getRentalRate() == null ? 0 : v.getRentalRate() * quantity)
            .billed(statements.stream().mapToLong(Expense::getAmount).sum())
            .alreadyBilled(!statements.isEmpty())
            .build();
    }

    /** Jours où l'engin était sorti. Un jour partagé par deux missions compte une fois. */
    static int daysUsed(List<Outing> outings, LocalDate from, LocalDate to) {
        Set<LocalDate> days = new HashSet<>();
        for (Outing o : outings) {
            LocalDate last = o.end().isAfter(to) ? to : o.end();
            for (LocalDate d = o.start().isBefore(from) ? from : o.start(); !d.isAfter(last); d = d.plusDays(1)) {
                days.add(d);
            }
        }
        return days.size();
    }

    /**
     * Heures moteur des missions rentrées dans la période. Une mission à cheval
     * sur deux périodes compte en entier dans celle de son retour, où les heures
     * sont connues.
     */
    static int hoursUsed(List<Outing> outings, LocalDate from, LocalDate to) {
        return outings.stream()
            .filter(o -> o.hours() != null && !o.end().isBefore(from) && !o.end().isAfter(to))
            .mapToInt(Outing::hours).sum();
    }

    /**
     * Sorties par engin. Les dates viennent du départ et du retour enregistrés :
     * celles de la mission ne sont que prévues.
     */
    private Map<String, List<Outing>> outings() {
        Map<String, LocalDate> started = new HashMap<>();
        Map<String, LocalDate> returned = new HashMap<>();
        for (AuditEvent e : auditEventRepository.findByEventTypeIn(
            List.of(AuditEventType.MISSION_STARTED, AuditEventType.MISSION_RETURNED))) {
            (e.getEventType() == AuditEventType.MISSION_STARTED ? started : returned)
                .put(e.getEntityId(), e.getCreatedAt().toLocalDate());
        }
        return missionRepository.findAll().stream()
            .filter(m -> m.getDepartureKm() != null)
            .collect(Collectors.groupingBy(m -> m.getVehicle().getId(), Collectors.mapping(m -> {
                boolean back = m.getArrivalKm() != null;
                LocalDate start = started.getOrDefault(m.getId(), m.getStartDate().toLocalDate());
                LocalDate end = back ? returned.getOrDefault(m.getId(), m.getEndDate().toLocalDate()) : LocalDate.now();
                Integer hours = back && m.getArrivalEngineHours() != null && m.getDepartureEngineHours() != null
                    ? m.getArrivalEngineHours() - m.getDepartureEngineHours() : null;
                return new Outing(start, end, hours);
            }, Collectors.toList())));
    }

    private static boolean overlaps(Expense e, LocalDate from, LocalDate to) {
        return e.getRentalFrom() != null && !e.getRentalFrom().isAfter(to) && !e.getRentalTo().isBefore(from);
    }

    private static void assertPeriod(LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new BusinessException("INVALID_PERIOD", "La date de début est postérieure à la date de fin.", 400);
        }
    }
}
