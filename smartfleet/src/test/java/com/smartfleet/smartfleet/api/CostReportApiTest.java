package com.smartfleet.smartfleet.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.*;
import com.smartfleet.smartfleet.security.TokenStore;
import com.smartfleet.smartfleet.service.CostReportService;
import com.smartfleet.smartfleet.service.MissionService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Coûts d'exploitation par engin, chantier, mois et mission (CDC §5.6).
 *
 * Le jeu d'essai est daté de 2031 pour qu'aucune donnée de démonstration ne
 * tombe dans les périodes interrogées.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class CostReportApiTest {

    @Autowired MockMvc mvc;
    @Autowired TokenStore tokenStore;
    @Autowired EntityManager em;
    @Autowired UserRepository userRepository;
    @Autowired DriverRepository driverRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired MissionRepository missionRepository;
    @Autowired FuelEntryRepository fuelEntryRepository;
    @Autowired ExpenseRepository expenseRepository;
    @Autowired MaintenanceRepository maintenanceRepository;
    @Autowired MissionService missionService;

    private final ObjectMapper json = new ObjectMapper();

    private String dg;
    private Vehicle a;
    private Vehicle b;
    private String north;
    private String south;
    private String m1;
    private String m2;

    @BeforeEach
    void setUp() {
        dg = token(user("Direction Coûts", UserRole.DG));
        a = vehicle();
        b = vehicle();
        String tag = UUID.randomUUID().toString().substring(0, 6);
        north = "Chantier Nord " + tag;
        south = "Chantier Sud " + tag;

        User op = user("Opérateur Coûts", UserRole.CONDUCTEUR);
        Driver d = driverRepository.save(Driver.builder()
            .name("Opérateur Coûts").email(op.getEmail()).phone("+2250700000088").user(op)
            .status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
        m1 = missionService.createMission(a.getId(), d.getId(),
            LocalDateTime.of(2031, 3, 1, 8, 0), LocalDateTime.of(2031, 3, 5, 18, 0),
            north, "SODECI", 100_000L, "tester").getId();
        m2 = missionService.createMission(b.getId(), d.getId(),
            LocalDateTime.of(2031, 4, 10, 8, 0), LocalDateTime.of(2031, 4, 12, 18, 0),
            south, "CIE", 50_000L, "tester").getId();
        Mission mission1 = missionRepository.findById(m1).orElseThrow();
        Mission mission2 = missionRepository.findById(m2).orElseThrow();

        // Un plein est daté de sa saisie : on le recule en mars 2031.
        FuelEntry fuel = fuelEntryRepository.saveAndFlush(FuelEntry.builder()
            .mission(mission1).quantity(50.0).cost(40_000).station("Total").build());
        em.createNativeQuery("update fuel_entries set created_at = ? where id = ?")
            .setParameter(1, LocalDateTime.of(2031, 3, 2, 10, 0))
            .setParameter(2, fuel.getId())
            .executeUpdate();

        expense(a, mission1, ExpenseCategory.PEAGE, 5_000, LocalDate.of(2031, 3, 2));
        expense(b, null, ExpenseCategory.LAVAGE, 7_000, LocalDate.of(2031, 4, 15));
        expense(b, mission2, ExpenseCategory.LOCATION, 80_000, LocalDate.of(2031, 4, 11));

        workshop(a, MaintenanceStatus.TERMINEE, 150_000, LocalDate.of(2031, 3, 20));
        // En cours : son coût n'est pas encore connu, il ne compte pas.
        workshop(a, MaintenanceStatus.EN_COURS, null, null);
        workshop(b, MaintenanceStatus.TERMINEE, 30_000, LocalDate.of(2031, 5, 2));

        em.flush();
        em.clear();
    }

    private User user(String name, UserRole role) {
        return userRepository.save(User.builder()
            .email(role.getValue() + "-" + UUID.randomUUID() + "@couts.test")
            .password("unused").name(name).role(role).enabled(true).build());
    }

    private String token(User user) {
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    private Vehicle vehicle() {
        String tag = UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        return vehicleRepository.save(Vehicle.builder()
            .code("CR-" + tag).type("Pelle").licensePlate("CI-CR-" + tag)
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(100).currentKm(100).engineHours(10).fuelLevel(90).build());
    }

    private void expense(Vehicle v, Mission m, ExpenseCategory category, long amount, LocalDate date) {
        expenseRepository.save(Expense.builder().vehicle(v).mission(m).category(category)
            .label(category.name()).amount(amount).expenseDate(date).build());
    }

    private void workshop(Vehicle v, MaintenanceStatus status, Integer cost, LocalDate completed) {
        maintenanceRepository.save(Maintenance.builder().vehicle(v).type(MaintenanceType.CORRECTIVE)
            .status(status).description("Intervention").cost(cost).completedDate(completed).build());
    }

    private ResultActions costs(String from, String to) throws Exception {
        var req = get("/api/reports/costs").header("Authorization", dg);
        if (from != null) req = req.param("from", from);
        if (to != null) req = req.param("to", to);
        return mvc.perform(req);
    }

    @Test
    @DisplayName("Mars : pleins, dépenses et atelier du mois, par engin, chantier et mois")
    void moisDeMars() throws Exception {
        costs("2031-03-01", "2031-03-31")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.from").value("2031-03-01"))
            .andExpect(jsonPath("$.totals.fuel").value(40_000))
            .andExpect(jsonPath("$.totals.expenses").value(5_000))
            .andExpect(jsonPath("$.totals.workshop").value(150_000))
            .andExpect(jsonPath("$.totals.total").value(195_000))
            .andExpect(jsonPath("$.expensesByCategory.PEAGE").value(5_000))
            .andExpect(jsonPath("$.expensesByCategory.LAVAGE").value(0))
            // Engin : A porte tout ; B, sans coût en mars, reste listé.
            .andExpect(jsonPath("$.byVehicle[?(@.key=='" + a.getId() + "')].total", contains(195_000)))
            .andExpect(jsonPath("$.byVehicle[?(@.key=='" + b.getId() + "')].total", contains(0)))
            // Chantier : le plein et le péage de la mission ; l'atelier à part, en dernier.
            .andExpect(jsonPath("$.bySite", hasSize(2)))
            .andExpect(jsonPath("$.bySite[0].key").value(north))
            .andExpect(jsonPath("$.bySite[0].total").value(45_000))
            .andExpect(jsonPath("$.bySite[0].detail").value("1 mission"))
            .andExpect(jsonPath("$.bySite[1].key").value(CostReportService.OFF_SITE))
            .andExpect(jsonPath("$.bySite[1].workshop").value(150_000))
            .andExpect(jsonPath("$.byMonth", hasSize(1)))
            .andExpect(jsonPath("$.byMonth[0].key").value("2031-03"))
            .andExpect(jsonPath("$.byMonth[0].label").value("mars 2031"))
            // Mission : coût complet face au budget ; la mission d'avril n'est pas listée.
            .andExpect(jsonPath("$.missions", hasSize(1)))
            .andExpect(jsonPath("$.missions[0].id").value(m1))
            .andExpect(jsonPath("$.missions[0].vehicleCode").value(a.getCode()))
            .andExpect(jsonPath("$.missions[0].fuel").value(40_000))
            .andExpect(jsonPath("$.missions[0].expenses").value(5_000))
            .andExpect(jsonPath("$.missions[0].total").value(45_000))
            .andExpect(jsonPath("$.missions[0].budgetRatio").value(45));
    }

    @Test
    @DisplayName("Mars-avril : dépassement de budget, chantiers triés par coût, hors chantier en dernier")
    void deuxMois() throws Exception {
        costs("2031-03-01", "2031-04-30")
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totals.total").value(195_000 + 7_000 + 80_000))
            .andExpect(jsonPath("$.bySite[0].key").value(south))
            .andExpect(jsonPath("$.bySite[0].total").value(80_000))
            .andExpect(jsonPath("$.bySite[1].key").value(north))
            .andExpect(jsonPath("$.bySite[2].key").value(CostReportService.OFF_SITE))
            .andExpect(jsonPath("$.bySite[2].total").value(157_000))
            .andExpect(jsonPath("$.byMonth[1].label").value("avril 2031"))
            .andExpect(jsonPath("$.missions", hasSize(2)))
            .andExpect(jsonPath("$.missions[0].id").value(m2))
            .andExpect(jsonPath("$.missions[0].total").value(80_000))
            .andExpect(jsonPath("$.missions[0].budgetRatio").value(160));
    }

    @Test
    @DisplayName("Chaque regroupement répartit exactement le total, mois à zéro compris")
    void regroupementsCoherents() throws Exception {
        String body = costs("2031-01-01", "2031-12-31").andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        JsonNode r = json.readTree(body);
        assertThat(r.at("/totals/total").asLong()).isEqualTo(195_000 + 7_000 + 80_000 + 30_000);
        assertThat(r.get("byMonth")).hasSize(12);
        assertThat(r.at("/byMonth/1/total").asLong()).isZero();
        assertThat(sum(r.get("byMonth"))).isEqualTo(r.at("/totals/total").asLong());
        assertThat(sum(r.get("bySite"))).isEqualTo(r.at("/totals/total").asLong());
        assertThat(sum(r.get("byVehicle"))).isEqualTo(r.at("/totals/total").asLong());

        // Sans période : toutes les données, démonstration comprise ; les
        // regroupements restent cohérents entre eux.
        JsonNode all = json.readTree(costs(null, null).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString());
        long total = all.at("/totals/total").asLong();
        assertThat(total).isGreaterThanOrEqualTo(312_000);
        assertThat(sum(all.get("byMonth"))).isEqualTo(total);
        assertThat(sum(all.get("bySite"))).isEqualTo(total);
        assertThat(sum(all.get("byVehicle"))).isEqualTo(total);
    }

    private static long sum(JsonNode lines) {
        long s = 0;
        for (JsonNode l : lines) {
            assertThat(l.get("total").asLong())
                .isEqualTo(l.get("fuel").asLong() + l.get("expenses").asLong() + l.get("workshop").asLong());
            s += l.get("total").asLong();
        }
        return s;
    }

    @Test
    @DisplayName("Période incohérente ou date mal écrite : 400")
    void periodeInvalide() throws Exception {
        costs("2031-05-01", "2031-03-01")
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        costs("2031-13-01", null)
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));
    }
}
