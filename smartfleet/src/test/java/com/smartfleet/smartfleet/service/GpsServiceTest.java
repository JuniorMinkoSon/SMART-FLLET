package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.GpsDtos;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.GpsTrackerRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Suivi GPS (CDC §6) : réception depuis Traccar, trajet, zone, rattachement. */
@SpringBootTest(properties = {"app.gps.token=secret-gps",
    "spring.datasource.url=jdbc:h2:mem:smartfleet-gps;DB_CLOSE_DELAY=-1;MODE=MySQL"})
@AutoConfigureMockMvc
@Transactional
class GpsServiceTest {

    @Autowired MockMvc mvc;
    @Autowired GpsService service;
    @Autowired AlertService alerts;
    @Autowired VehicleService vehicleService;
    @Autowired VehicleRepository vehicles;
    @Autowired GpsTrackerRepository trackers;

    private String vehicleId;
    private final String device = "86" + UUID.randomUUID();
    private final Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);

    @BeforeEach
    void setUp() {
        vehicleId = vehicle().getId();
    }

    private Vehicle vehicle() {
        String tag = UUID.randomUUID().toString().substring(0, 8);
        return vehicles.save(Vehicle.builder().code("GPS-" + tag).type("Pelle").licensePlate("CI-" + tag)
            .status(VehicleStatus.DISPONIBLE).initialKm(0).currentKm(0).engineHours(0).fuelLevel(80).build());
    }

    private GpsDtos.LinkRequest link(Integer radius) {
        return new GpsDtos.LinkRequest(device, radius == null ? null : 5.35, radius == null ? null : -4.0, radius);
    }

    /** Message tel que Traccar l'envoie, champs inutiles compris. */
    private void send(String token, String deviceId, double lat, double lon, Instant at, int expected) throws Exception {
        mvc.perform(post("/api/gps/positions").header("X-Gps-Token", token).contentType(MediaType.APPLICATION_JSON)
            .content("{\"position\":{\"id\":7,\"attributes\":{\"motion\":true},\"protocol\":\"osmand\",\"valid\":true,"
                + "\"fixTime\":\"" + at.toString().replace("Z", ".000+00:00") + "\",\"latitude\":" + lat
                + ",\"longitude\":" + lon + ",\"speed\":10},\"device\":{\"id\":1,\"name\":\"x\",\"uniqueId\":\""
                + deviceId + "\"}}")).andExpect(status().is(expected));
    }

    private GpsTracker tracker() {
        return trackers.findByVehicle_Id(vehicleId).orElseThrow();
    }

    @Test
    @DisplayName("Un point met à jour la position ; un point en retard ou répété ne la fait pas reculer")
    void reception() throws Exception {
        service.link(vehicleId, link(null), "t");
        send("secret-gps", device, 5.36, -4.01, now, 204);
        send("secret-gps", device, 5.30, -4.20, now.minusSeconds(60), 204);
        send("secret-gps", device, 5.36, -4.01, now, 204);
        assertThat(tracker().getLastLatitude()).isEqualTo(5.36);
        assertThat(tracker().getLastSpeed()).isEqualTo(18.52);
        assertThat(tracker().getLastAt()).isEqualTo(now);
        LocalDate day = LocalDate.ofInstant(now.minusSeconds(60), GpsService.ZONE);
        assertThat(service.day(vehicleId, day).points()).isNotEmpty().hasSizeLessThanOrEqualTo(2);
    }

    @Test
    @DisplayName("Sans le bon jeton, rien n'est accepté ; un point sans satellite est ignoré")
    void refus() throws Exception {
        service.link(vehicleId, link(null), "t");
        send("faux", device, 5.36, -4.01, now, 401);
        send("secret-gps", device, 0, 0, now, 204);
        send("secret-gps", device, 5.36, -4.01, now.plusSeconds(86_400), 204);
        assertThat(tracker().getLastAt()).isNull();
    }

    @Test
    @DisplayName("Un boîtier inconnu est proposé, puis disparaît de la liste une fois rattaché")
    void boitierInconnu() throws Exception {
        send("secret-gps", device, 5.36, -4.01, now, 204);
        assertThat(service.overview().unknownDevices()).extracting(GpsDtos.UnknownDevice::deviceId).contains(device);
        service.link(vehicleId, link(null), "t");
        assertThat(service.overview().unknownDevices()).extracting(GpsDtos.UnknownDevice::deviceId).doesNotContain(device);
    }

    @Test
    @DisplayName("Hors de la zone : alerte urgente, levée au retour dans la zone")
    void zone() throws Exception {
        service.link(vehicleId, link(1000), "t");
        send("secret-gps", device, 5.40, -4.0, now.minusSeconds(60), 204);
        assertThat(alerts.currentAlerts()).anyMatch(a -> a.getId().equals("gps-zone:" + vehicleId));
        send("secret-gps", device, 5.351, -4.0, now, 204);
        assertThat(alerts.currentAlerts()).noneMatch(a -> a.getId().equals("gps-zone:" + vehicleId));
    }

    @Test
    @DisplayName("Un boîtier ne sert qu'à un engin, sauf si le premier a quitté le parc")
    void unSeulEngin() {
        service.link(vehicleId, link(null), "t");
        Vehicle other = vehicle();
        assertThatThrownBy(() -> service.link(other.getId(), link(null), "t"))
            .isInstanceOf(BusinessException.class).hasMessageContaining("déjà sur l'engin");
        vehicles.findById(vehicleId).orElseThrow().setArchivedAt(java.time.LocalDateTime.now());
        assertThat(service.link(other.getId(), link(null), "t").deviceId()).isEqualTo(device);
    }

    @Test
    @DisplayName("Un engin suivi mais sans historique reste supprimable")
    void suppression() throws Exception {
        service.link(vehicleId, link(null), "t");
        send("secret-gps", device, 5.36, -4.01, now, 204);
        vehicleService.deleteVehicle(vehicleId, "t");
        vehicles.flush();
        assertThat(vehicles.findById(vehicleId)).isEmpty();
    }

    @Test
    @DisplayName("Trajet : la dérive à l'arrêt ne compte ni en distance ni en roulage")
    void trajet() {
        Instant t = Instant.parse("2026-12-01T08:00:00Z");
        GpsDtos.Day day = GpsService.summarize(List.of(
            new GpsDtos.Point(t, 5.0, -4.0, 0),
            new GpsDtos.Point(t.plusSeconds(600), 5.0899, -4.0, 60),
            new GpsDtos.Point(t.plusSeconds(4200), 5.0901, -4.0, 0)));
        assertThat(day.distanceKm()).isEqualTo(10.0);
        assertThat(day.movingMinutes()).isEqualTo(10);
        assertThat(day.stoppedMinutes()).isEqualTo(60);
    }
}
