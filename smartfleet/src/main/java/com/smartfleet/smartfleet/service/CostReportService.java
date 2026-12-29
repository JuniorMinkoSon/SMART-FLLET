package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.CostReportResponse;
import com.smartfleet.smartfleet.dto.CostReportResponse.CostLine;
import com.smartfleet.smartfleet.dto.CostReportResponse.MissionCost;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.ExpenseRepository;
import com.smartfleet.smartfleet.repository.FuelEntryRepository;
import com.smartfleet.smartfleet.repository.MaintenanceRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.*;
import java.util.function.Function;

/**
 * Coûts d'exploitation par engin, par chantier et par mois (CDC §5.6).
 *
 * Mêmes règles que l'écran Dépenses : un plein compte à sa date de saisie,
 * une dépense à sa date, une intervention d'atelier à sa date de clôture et
 * seulement une fois clôturée avec un coût. Calcul en mémoire, comme la
 * synthèse de flotte : à l'échelle d'un parc, c'est lisible et suffisant.
 */
@Service
@RequiredArgsConstructor
public class CostReportService {

    /** Regroupe les coûts sans mission : dépenses hors mission et atelier. */
    public static final String OFF_SITE = "Hors chantier";

    /** Au-delà, seuls les mois qui ont des coûts sont listés. */
    private static final int MAX_EMPTY_MONTHS = 120;

    private final FuelEntryRepository fuelEntryRepository;
    private final ExpenseRepository expenseRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final MissionRepository missionRepository;
    private final VehicleRepository vehicleRepository;

    private enum Kind { FUEL, EXPENSE, WORKSHOP }

    /** Un coût, quelle que soit sa source, rattaché à son engin et à sa mission. */
    private record Cost(Kind kind, LocalDate date, Vehicle vehicle, Mission mission, long amount) {}

    private static final class Sum {
        long fuel;
        long expenses;
        long workshop;

        void add(Cost c) {
            switch (c.kind()) {
                case FUEL -> fuel += c.amount();
                case EXPENSE -> expenses += c.amount();
                case WORKSHOP -> workshop += c.amount();
            }
        }

        long total() {
            return fuel + expenses + workshop;
        }

        CostLine line(String key, String label, String detail) {
            return CostLine.builder().key(key).label(label).detail(detail)
                .fuel(fuel).expenses(expenses).workshop(workshop).total(total()).build();
        }
    }

    @Transactional(readOnly = true)
    public CostReportResponse build(LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessException("INVALID_PERIOD",
                "La date de début est postérieure à la date de fin.", 400);
        }

        List<Cost> all = allCosts();
        List<Cost> costs = all.stream().filter(c -> within(c.date(), from, to)).toList();

        Sum totals = new Sum();
        costs.forEach(totals::add);

        Map<String, Long> byCategory = new LinkedHashMap<>();
        for (ExpenseCategory category : ExpenseCategory.values()) {
            byCategory.put(category.name(), 0L);
        }
        for (Expense e : expenseRepository.findAll()) {
            if (within(e.getExpenseDate(), from, to)) {
                byCategory.merge(e.getCategory().name(), e.getAmount(), Long::sum);
            }
        }

        return CostReportResponse.builder()
            .from(from)
            .to(to)
            .generatedAt(LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME))
            .totals(totals.line("total", "Total", null))
            .expensesByCategory(byCategory)
            .byVehicle(byVehicle(costs))
            .bySite(bySite(costs))
            .byMonth(byMonth(costs, from, to))
            .missions(missions(all, from, to))
            .build();
    }

    // ------------------------------------------------------------------

    private List<Cost> allCosts() {
        List<Cost> costs = new ArrayList<>();
        for (FuelEntry f : fuelEntryRepository.findAll()) {
            Mission m = f.getMission();
            costs.add(new Cost(Kind.FUEL,
                f.getCreatedAt() == null ? null : f.getCreatedAt().toLocalDate(),
                m == null ? null : m.getVehicle(), m, f.getCost() == null ? 0 : f.getCost()));
        }
        for (Expense e : expenseRepository.findAll()) {
            costs.add(new Cost(Kind.EXPENSE, e.getExpenseDate(), e.getVehicle(), e.getMission(),
                e.getAmount() == null ? 0 : e.getAmount()));
        }
        for (Maintenance mt : maintenanceRepository.findAll()) {
            // Le coût d'une intervention n'est connu qu'à sa clôture.
            if (mt.getStatus() != MaintenanceStatus.TERMINEE || mt.getCost() == null || mt.getCost() <= 0) {
                continue;
            }
            costs.add(new Cost(Kind.WORKSHOP, mt.getCompletedDate(), mt.getVehicle(), null, mt.getCost()));
        }
        return costs;
    }

    private static boolean within(LocalDate date, LocalDate from, LocalDate to) {
        if (from == null && to == null) {
            return true;
        }
        if (date == null) {
            return false;
        }
        return (from == null || !date.isBefore(from)) && (to == null || !date.isAfter(to));
    }

    private List<CostLine> byVehicle(List<Cost> costs) {
        // Le parc entier, même sans coût : un engin qui ne coûte rien est
        // peut-être un engin qui ne travaille pas, la direction doit le voir.
        Map<String, Vehicle> vehicles = new LinkedHashMap<>();
        for (Vehicle v : vehicleRepository.findByArchivedAtIsNull()) {
            vehicles.put(v.getId(), v);
        }
        Map<String, Sum> sums = new HashMap<>();
        for (Vehicle v : vehicles.values()) {
            sums.put(v.getId(), new Sum());
        }
        for (Cost c : costs) {
            if (c.vehicle() == null) {
                continue;
            }
            vehicles.putIfAbsent(c.vehicle().getId(), c.vehicle());
            sums.computeIfAbsent(c.vehicle().getId(), k -> new Sum()).add(c);
        }
        return vehicles.values().stream()
            .map(v -> sums.get(v.getId()).line(v.getId(), v.getCode(),
                v.getType() + (v.getArchivedAt() != null ? " · retiré du parc" : "")))
            .sorted(Comparator.comparingLong(CostLine::getTotal).reversed()
                .thenComparing(CostLine::getLabel))
            .toList();
    }

    private List<CostLine> bySite(List<Cost> costs) {
        Map<String, Sum> sums = new HashMap<>();
        Map<String, Set<String>> missionsBySite = new HashMap<>();
        for (Cost c : costs) {
            String site = siteOf(c.mission());
            sums.computeIfAbsent(site, k -> new Sum()).add(c);
            if (c.mission() != null) {
                missionsBySite.computeIfAbsent(site, k -> new HashSet<>()).add(c.mission().getId());
            }
        }
        List<CostLine> lines = new ArrayList<>();
        sums.forEach((site, sum) -> {
            int n = missionsBySite.getOrDefault(site, Set.of()).size();
            String detail = OFF_SITE.equals(site)
                ? "Dépenses hors mission, atelier"
                : n + (n > 1 ? " missions" : " mission");
            lines.add(sum.line(site, site, detail));
        });
        // Les chantiers d'abord, du plus coûteux au moins coûteux ; le reste en dernier.
        lines.sort(Comparator.comparing((CostLine l) -> OFF_SITE.equals(l.getKey()))
            .thenComparing(Comparator.comparingLong(CostLine::getTotal).reversed())
            .thenComparing(CostLine::getLabel));
        return lines;
    }

    private static String siteOf(Mission m) {
        if (m == null) {
            return OFF_SITE;
        }
        String site = m.getSite() == null ? "" : m.getSite().trim();
        return site.isEmpty() ? "Chantier non renseigné" : site;
    }

    private List<CostLine> byMonth(List<Cost> costs, LocalDate from, LocalDate to) {
        Map<YearMonth, Sum> sums = new TreeMap<>();
        Sum undated = new Sum();
        boolean hasUndated = false;
        for (Cost c : costs) {
            if (c.date() == null) {
                undated.add(c);
                hasUndated = true;
            } else {
                sums.computeIfAbsent(YearMonth.from(c.date()), k -> new Sum()).add(c);
            }
        }

        // Mois sans coût inclus entre les bornes : un mois à zéro est une
        // information, pas une absence de donnée.
        YearMonth start = from != null ? YearMonth.from(from)
            : sums.keySet().stream().findFirst().orElse(null);
        YearMonth end = to != null ? YearMonth.from(to)
            : sums.keySet().stream().reduce((a, b) -> b).orElse(null);
        if (start != null && end != null && !start.isAfter(end)
            && start.until(end, java.time.temporal.ChronoUnit.MONTHS) <= MAX_EMPTY_MONTHS) {
            for (YearMonth m = start; !m.isAfter(end); m = m.plusMonths(1)) {
                sums.putIfAbsent(m, new Sum());
            }
        }

        List<CostLine> lines = new ArrayList<>();
        sums.forEach((month, sum) -> lines.add(sum.line(month.toString(), monthLabel(month), null)));
        if (hasUndated) {
            lines.add(undated.line("", "Date inconnue", null));
        }
        return lines;
    }

    static String monthLabel(YearMonth month) {
        return month.getMonth().getDisplayName(TextStyle.FULL, Locale.FRENCH) + " " + month.getYear();
    }

    private List<MissionCost> missions(List<Cost> all, LocalDate from, LocalDate to) {
        Map<String, Sum> sums = new HashMap<>();
        for (Cost c : all) {
            if (c.mission() != null) {
                sums.computeIfAbsent(c.mission().getId(), k -> new Sum()).add(c);
            }
        }
        Function<LocalDateTime, LocalDate> day = t -> t == null ? null : t.toLocalDate();
        return missionRepository.findAll().stream()
            // Une mission annulée n'a de place ici que si elle a coûté quelque chose.
            .filter(m -> m.getStatus() != MissionStatus.ANNULEE || sums.containsKey(m.getId()))
            .filter(m -> overlaps(day.apply(m.getStartDate()), day.apply(m.getEndDate()), from, to))
            .sorted(Comparator.comparing(Mission::getStartDate,
                Comparator.nullsLast(Comparator.<LocalDateTime>reverseOrder())))
            .map(m -> {
                Sum s = sums.getOrDefault(m.getId(), new Sum());
                long budget = m.getBudget() == null ? 0 : m.getBudget();
                return MissionCost.builder()
                    .id(m.getId())
                    .code(m.getCode())
                    .site(m.getSite())
                    .client(m.getClient())
                    .vehicleCode(m.getVehicle() == null ? null : m.getVehicle().getCode())
                    .status(m.getStatus() == null ? null : m.getStatus().name())
                    .startDate(day.apply(m.getStartDate()))
                    .endDate(day.apply(m.getEndDate()))
                    .budget(budget)
                    .fuel(s.fuel)
                    .expenses(s.expenses)
                    .total(s.total())
                    .budgetRatio(budget > 0 ? (int) Math.round(s.total() * 100.0 / budget) : null)
                    .build();
            })
            .toList();
    }

    /** Mission active sur au moins un jour de la période. */
    private static boolean overlaps(LocalDate start, LocalDate end, LocalDate from, LocalDate to) {
        if (from == null && to == null) {
            return true;
        }
        if (start == null || end == null) {
            return false;
        }
        return (to == null || !start.isAfter(to)) && (from == null || !end.isBefore(from));
    }
}
