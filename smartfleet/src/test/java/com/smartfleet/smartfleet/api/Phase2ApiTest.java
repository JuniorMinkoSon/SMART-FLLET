package com.smartfleet.smartfleet.api;

import com.jayway.jsonpath.JsonPath;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.repository.*;
import com.smartfleet.smartfleet.security.TokenStore;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Doublons refusés ou signalés, incidents, entretiens programmés et locations (CDC §6). */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class Phase2ApiTest {

    @Autowired MockMvc mvc;
    @Autowired TokenStore tokenStore;
    @Autowired UserRepository users;
    @Autowired DriverRepository drivers;
    @Autowired VehicleRepository vehicles;
    @Autowired MissionRepository missions;
    @Autowired MaintenanceRepository maintenances;
    @Autowired EntityManager em;

    private String tag;
    private String manager;
    private String operator;
    private Driver driver;
    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        tag = UUID.randomUUID().toString().substring(0, 8);
        manager = token(user(UserRole.GESTIONNAIRE));
        User op = user(UserRole.CONDUCTEUR);
        operator = token(op);
        driver = drivers.save(Driver.builder().name("Op " + tag).email(op.getEmail()).phone("+2250700000001")
            .user(op).status(DriverStatus.DISPONIBLE).skills("[]").licenseType("C")
            .vehicleCategories("[\"Pelle\"]").build());
        vehicle = vehicles.save(engine("P2-" + tag).build());
    }

    private Vehicle.VehicleBuilder engine(String code) {
        return Vehicle.builder().code(code).type("Pelle").licensePlate("CI-" + code).status(VehicleStatus.DISPONIBLE)
            .initialKm(1000).currentKm(1000).initialEngineHours(100).engineHours(100).fuelLevel(80);
    }

    private User user(UserRole role) {
        return users.save(User.builder().email(UUID.randomUUID() + "@p2.test").password("unused")
            .name("Compte " + role).role(role).enabled(true).build());
    }

    private String token(User user) {
        String token = UUID.randomUUID().toString();
        tokenStore.register(token, user);
        return "Bearer " + token;
    }

    private Mission mission(Vehicle v, MissionStatus status) {
        return missions.save(Mission.builder().code("M-" + UUID.randomUUID()).site("Chantier " + tag)
            .startDate(LocalDate.now().atStartOfDay()).endDate(LocalDate.now().atTime(18, 0))
            .budget(0L).vehicle(v).driver(driver).status(status).build());
    }

    private ResultActions send(String who, String path, String body) throws Exception {
        var req = post(path).header("Authorization", who).contentType(MediaType.APPLICATION_JSON);
        return mvc.perform(body == null ? req : req.content(body.replace('\'', '"')));
    }

    private ResultActions read(String path) throws Exception {
        return mvc.perform(get(path).header("Authorization", manager));
    }

    private static String id(ResultActions r) throws Exception {
        return JsonPath.read(r.andReturn().getResponse().getContentAsString(), "$.id");
    }

    private String newEngine(String code, String plate, String brand, String site) {
        return "{'code':'" + code + "','type':'Pelle','licensePlate':'" + plate + "','brand':'" + brand
            + "','site':'" + site + "','initialKm':0,'fuelLevel':50}";
    }

    // ------------------------------------------------------------------ doublons

    @Test
    @DisplayName("Marque et chantier : une variante reprend l'orthographe en usage ; plaque et code en double refusés")
    void referentiels() throws Exception {
        send(manager, "/api/vehicles", newEngine("A-" + tag, "AA " + tag, "Zoom" + tag, "Chantier Abobo " + tag))
            .andExpect(status().isCreated());
        send(manager, "/api/vehicles", newEngine("B-" + tag, "BB " + tag, "ZOOM " + tag, "abobo-" + tag))
            .andExpect(jsonPath("$.brand").value("Zoom" + tag))
            .andExpect(jsonPath("$.site").value("Chantier Abobo " + tag));
        send(manager, "/api/vehicles", newEngine("C-" + tag, "CC " + tag, "cat", ""))
            .andExpect(jsonPath("$.brand").value("Caterpillar"));
        send(manager, "/api/vehicles", newEngine("D-" + tag, "aa-" + tag, "", ""))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("VEHICLE_PLATE_EXISTS"));
        send(manager, "/api/vehicles", newEngine("a " + tag, "DD " + tag, "", ""))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("VEHICLE_CODE_EXISTS"));
    }

    @Test
    @DisplayName("Un opérateur ne se crée pas deux fois, même avec une casse ou un indicatif différents")
    void operateurs() throws Exception {
        String body = "{'name':'%s','email':'%s','phone':'%s','matricule':'%s','licenseType':'C'}";
        send(manager, "/api/drivers", body.formatted("Awa Koné " + tag, "awa" + tag + "@x.ci", "0701020304", "MT" + tag))
            .andExpect(status().isCreated());
        send(manager, "/api/drivers", body.formatted("Autre", "b" + tag + "@x.ci", "0709999999", "mt" + tag + " "))
            .andExpect(jsonPath("$.code").value("MATRICULE_EXISTS"));
        send(manager, "/api/drivers", body.formatted("Autre", "AWA" + tag + "@x.ci", "0709999999", "N" + tag))
            .andExpect(jsonPath("$.code").value("DRIVER_EMAIL_EXISTS"));
        send(manager, "/api/drivers", body.formatted("awa kone " + tag, "c" + tag + "@x.ci", "+225 07 01 02 03 04", "O" + tag))
            .andExpect(jsonPath("$.code").value("DRIVER_EXISTS"));
    }

    @Test
    @DisplayName("Plein et dépense identiques : signalés, puis acceptés si l'utilisateur confirme")
    void saisiesIdentiques() throws Exception {
        String m = mission(vehicle, MissionStatus.EN_COURS).getId();
        String fuel = "{'quantity':50,'cost':40000,'station':'Total'%s}";
        send(operator, "/api/fuel-entries?missionId=" + m, fuel.formatted("")).andExpect(status().isCreated());
        send(operator, "/api/fuel-entries?missionId=" + m, fuel.formatted(""))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSSIBLE_DUPLICATE"));
        send(operator, "/api/fuel-entries?missionId=" + m, fuel.formatted(",'confirmDuplicate':true"))
            .andExpect(status().isCreated());

        String toll = "{'missionId':'" + m + "','category':'PEAGE','label':'%s','amount':2000,'date':'" + LocalDate.now() + "'%s}";
        send(operator, "/api/expenses", toll.formatted("Péage aller", "")).andExpect(status().isCreated());
        send(operator, "/api/expenses", toll.formatted("Péage retour", ""))
            .andExpect(jsonPath("$.code").value("POSSIBLE_DUPLICATE"));
        send(operator, "/api/expenses", toll.formatted("Péage retour", ",'confirmDuplicate':true"))
            .andExpect(status().isCreated());
    }

    @Test
    @DisplayName("Une réparation comptée à l'atelier ne se recompte pas en dépense, ni l'inverse")
    void reparationComptee() throws Exception {
        String work = "{'vehicleId':'" + vehicle.getId() + "','type':'CORRECTIVE','description':'%s'}";
        String first = id(send(manager, "/api/maintenances", work.formatted("Freins")));
        send(manager, "/api/maintenances", work.formatted("freins ")).andExpect(jsonPath("$.code").value("MAINTENANCE_EXISTS"));
        send(manager, "/api/maintenances/" + first + "/complete", "{'cost':75000}").andExpect(status().isOk());
        String expense = "{'vehicleId':'" + vehicle.getId() + "','category':'REPARATION','label':'Garage','amount':%d,'date':'"
            + LocalDate.now() + "'}";
        send(manager, "/api/expenses", expense.formatted(75000)).andExpect(jsonPath("$.code").value("POSSIBLE_DUPLICATE"));
        send(manager, "/api/expenses", expense.formatted(30000)).andExpect(status().isCreated());

        String second = id(send(manager, "/api/maintenances", work.formatted("Embrayage")));
        send(manager, "/api/maintenances/" + second + "/complete", "{'cost':30000}")
            .andExpect(jsonPath("$.code").value("POSSIBLE_DUPLICATE"));
        send(manager, "/api/maintenances/" + second + "/complete", "{'cost':0}").andExpect(status().isOk());
    }

    @Test
    @DisplayName("Deux contrôles critiques n'ouvrent qu'une intervention, complétée du second constat")
    void deuxControlesCritiques() throws Exception {
        String check = "{'vehicleId':'" + vehicle.getId() + "','type':'PERIODIQUE','tyresOk':%s,'brakesOk':false,"
            + "'lightsOk':true,'bodyworkOk':true,'anomaly':'constat'}";
        send(manager, "/api/inspections", check.formatted("true")).andExpect(status().isCreated());
        send(manager, "/api/inspections", check.formatted("false")).andExpect(status().isCreated());
        read("/api/maintenances?vehicleId=" + vehicle.getId())
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].description", containsString("pneus, freins")));
    }

    // ----------------------------------------------------------------- incidents

    @Test
    @DisplayName("Incident signalé sur le terrain, réparé à l'atelier, réglé par la clôture")
    void incidentRepare() throws Exception {
        String m = mission(vehicle, MissionStatus.EN_COURS).getId();
        String body = "{'vehicleId':'" + vehicle.getId() + "','missionId':'" + m
            + "','type':'PANNE','description':'Fuite hydraulique','immobilized':true}";
        String incident = id(send(operator, "/api/incidents", body).andExpect(status().isCreated()));
        send(operator, "/api/incidents", body).andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("INCIDENT_ALREADY_OPEN"));
        read("/api/alerts").andExpect(jsonPath("$[?(@.id == 'incident:" + incident + "')].severity", contains("urgent")));

        send(manager, "/api/incidents/" + incident + "/workshop", null).andExpect(jsonPath("$.status").value("EN_ATELIER"));
        send(manager, "/api/incidents/" + incident + "/workshop", null).andExpect(status().isConflict());
        Maintenance work = maintenances.findByVehicle_IdOrderByCreatedAtDesc(vehicle.getId()).get(0);
        assertThat(work.getDescription()).contains("Fuite hydraulique");

        // Annulée, l'intervention rend l'incident au chef de projet.
        send(manager, "/api/maintenances/" + work.getId() + "/cancel", null).andExpect(status().isOk());
        read("/api/incidents").andExpect(jsonPath("$[?(@.id == '" + incident + "')].status", contains("SIGNALE")));

        send(manager, "/api/incidents/" + incident + "/workshop", null).andExpect(status().isOk());
        work = maintenances.findByVehicle_IdAndStatusIn(vehicle.getId(), java.util.List.of(MaintenanceStatus.PLANIFIEE)).get(0);
        send(manager, "/api/maintenances/" + work.getId() + "/complete", "{'cost':50000,'notes':'Flexible changé'}")
            .andExpect(status().isOk());
        read("/api/incidents").andExpect(jsonPath("$[?(@.id == '" + incident + "')].status", contains("RESOLU")))
            .andExpect(jsonPath("$[?(@.id == '" + incident + "')].resolution", contains("Réparé à l'atelier : Flexible changé")));
    }

    @Test
    @DisplayName("L'incident rejoint la réparation déjà ouverte, et un opérateur ne signale que sur sa mission")
    void incidentRattache() throws Exception {
        send(manager, "/api/maintenances", "{'vehicleId':'" + vehicle.getId() + "','type':'CORRECTIVE','description':'Freins'}");
        String incident = id(send(manager, "/api/incidents", "{'vehicleId':'" + vehicle.getId()
            + "','type':'ACCIDENT','description':'Choc arrière'}"));
        send(manager, "/api/incidents/" + incident + "/workshop", null).andExpect(status().isOk());
        assertThat(maintenances.countByVehicle_Id(vehicle.getId())).isEqualTo(1);

        send(operator, "/api/incidents", "{'vehicleId':'" + vehicle.getId() + "','type':'VOL','description':'x'}")
            .andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------- entretiens programmés

    @Test
    @DisplayName("L'échéance ouvre une seule intervention, sans arrêter l'engin ; la clôture relance le cycle")
    void entretienProgramme() throws Exception {
        String plan = "{'vehicleId':'" + vehicle.getId() + "','label':'%s','everyHours':250}";
        send(manager, "/api/maintenance-plans", plan.formatted("Vidange")).andExpect(status().isCreated())
            .andExpect(jsonPath("$.remainingHours").value(250)).andExpect(jsonPath("$.state").value("OK"));
        send(manager, "/api/maintenance-plans", plan.formatted("vidange")).andExpect(jsonPath("$.code").value("PLAN_EXISTS"));
        send(manager, "/api/maintenance-plans", "{'vehicleId':'" + vehicle.getId() + "','label':'Filtres'}")
            .andExpect(jsonPath("$.code").value("INTERVAL_REQUIRED"));

        for (int hours : new int[] {355, 360}) {
            Mission m = mission(vehicle, MissionStatus.EN_COURS);
            m.setDepartureKm(1000);
            m.setDepartureEngineHours(vehicle.getEngineHours());
            send(operator, "/api/missions/" + m.getId() + "/return", "{'km':1000,'engineHours':" + hours
                + ",'fuel':50,'checklist':{'tyresOk':true,'brakesOk':true,'lightsOk':true,'bodyworkOk':true}}")
                .andExpect(status().isOk());
            send(manager, "/api/missions/" + m.getId() + "/validate", "{'isConform':true}").andExpect(status().isOk());
            assertThat(vehicle.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
        }
        var open = maintenances.findByVehicle_IdOrderByCreatedAtDesc(vehicle.getId());
        assertThat(open).hasSize(1);
        read("/api/alerts").andExpect(jsonPath("$[?(@.rule == 'MAINTENANCE_PLAN_DUE' && @.resourceId == '"
            + vehicle.getId() + "')].detail", contains(containsString("dépassé de 10 h"))));

        send(manager, "/api/maintenances/" + open.get(0).getId() + "/start", null).andExpect(status().isOk());
        assertThat(vehicle.getStatus()).isEqualTo(VehicleStatus.MAINTENANCE);
        send(manager, "/api/maintenances/" + open.get(0).getId() + "/complete", "{'cost':60000}").andExpect(status().isOk());
        assertThat(vehicle.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
        read("/api/maintenance-plans").andExpect(jsonPath("$[?(@.vehicleId == '" + vehicle.getId() + "')].remainingHours",
            contains(250)));
    }

    @Test
    @DisplayName("Annuler une intervention ne rend pas disponible un engin en mission")
    void annulationPendantMission() throws Exception {
        String work = id(send(manager, "/api/maintenances", "{'vehicleId':'" + vehicle.getId() + "','description':'Graissage'}"));
        vehicle.setStatus(VehicleStatus.EN_MISSION);
        send(manager, "/api/maintenances/" + work + "/start", null).andExpect(jsonPath("$.code").value("VEHICLE_ON_MISSION"));
        send(manager, "/api/maintenances/" + work + "/cancel", null).andExpect(status().isOk());
        assertThat(vehicle.getStatus()).isEqualTo(VehicleStatus.EN_MISSION);
    }

    // ------------------------------------------------------------------ locations

    @Test
    @DisplayName("La location se calcule sur l'usage, devient une dépense, et ne se facture pas deux fois")
    void location() throws Exception {
        Vehicle rented = vehicles.save(engine("LOC-" + tag).ownership(VehicleOwnership.EXTERNE).ownerCompany("Loueur")
            .rentalRate(150_000L).rentalRateUnit(RentalRateUnit.JOUR).build());
        LocalDate day = LocalDate.now().minusDays(20);
        missions.save(Mission.builder().code("L-" + tag).site("S").budget(0L).vehicle(rented).driver(driver)
            .status(MissionStatus.CLOTUREE).startDate(day.atStartOfDay()).endDate(day.plusDays(2).atTime(18, 0))
            .departureKm(1000).arrivalKm(1100).departureEngineHours(100).arrivalEngineHours(120).build());
        String period = "from=" + day.minusDays(5) + "&to=" + day.plusDays(10);
        String line = "$[?(@.vehicleId == '" + rented.getId() + "')]";
        read("/api/rentals?" + period).andExpect(jsonPath(line + ".quantity", contains(3)))
            .andExpect(jsonPath(line + ".amount", contains(450_000)))
            .andExpect(jsonPath(line + ".alreadyBilled", contains(false)));

        String bill = "{'vehicleId':'" + rented.getId() + "','from':'%s','to':'%s'}";
        String first = bill.formatted(day.minusDays(5), day.plusDays(10));
        String expense = id(send(manager, "/api/rentals", first).andExpect(status().isCreated())
            .andExpect(jsonPath("$.category").value("LOCATION")).andExpect(jsonPath("$.amount").value(450_000)));
        send(manager, "/api/rentals", bill.formatted(day.plusDays(1), day.plusDays(12)))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RENTAL_ALREADY_BILLED"));
        send(manager, "/api/expenses", "{'vehicleId':'" + rented.getId() + "','category':'LOCATION','label':'Location','amount':1,'date':'"
            + day + "'}").andExpect(jsonPath("$.code").value("POSSIBLE_DUPLICATE"));
        read("/api/rentals?" + period).andExpect(jsonPath(line + ".billed", contains(450_000)));

        mvc.perform(delete("/api/expenses/" + expense).header("Authorization", manager)).andExpect(status().isNoContent());
        em.flush();
        send(manager, "/api/rentals", first).andExpect(status().isCreated());
        em.flush();

        send(manager, "/api/rentals", bill.formatted(day.plusDays(11), LocalDate.now()))
            .andExpect(jsonPath("$.code").value("FUTURE_DATE"));
        send(manager, "/api/rentals", bill.formatted(day.plusDays(11), day.plusDays(12)))
            .andExpect(jsonPath("$.code").value("NOTHING_TO_BILL"));
        send(manager, "/api/rentals", "{'vehicleId':'" + vehicle.getId() + "','from':'2026-01-01','to':'2026-01-02'}")
            .andExpect(jsonPath("$.code").value("NOT_RENTED"));
    }
}
