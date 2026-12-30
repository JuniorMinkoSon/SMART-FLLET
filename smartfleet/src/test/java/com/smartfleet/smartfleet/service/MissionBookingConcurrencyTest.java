package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.ConflictException;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * ANTI-OVERBOOKING sous accès simultanés.
 *
 * Volontairement sans @Transactional : chaque demande s'exécute dans sa
 * propre transaction, comme deux chefs de projet qui valident au même instant.
 * Avant le verrouillage, huit créations simultanées du même engin passaient
 * toutes le contrôle de chevauchement.
 */
@SpringBootTest
class MissionBookingConcurrencyTest {

    private static final int REQUESTS = 8;

    @Autowired MissionService missionService;
    @Autowired MissionRepository missionRepository;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired DriverRepository driverRepository;

    private final List<Vehicle> vehicles = new ArrayList<>();
    private final List<Driver> drivers = new ArrayList<>();

    @AfterEach
    void cleanUp() {
        for (Vehicle v : vehicles) {
            missionRepository.findAll().stream()
                .filter(m -> m.getVehicle().getId().equals(v.getId()))
                .forEach(missionRepository::delete);
        }
        driverRepository.deleteAll(drivers);
        vehicleRepository.deleteAll(vehicles);
    }

    private Vehicle vehicle() {
        String tag = Long.toString(System.nanoTime(), 36).toUpperCase();
        Vehicle v = vehicleRepository.save(Vehicle.builder()
            .code("CC-" + tag).type("Pelle").licensePlate("CI-CC-" + tag)
            .status(VehicleStatus.DISPONIBLE)
            .initialKm(0).currentKm(0).engineHours(0).fuelLevel(100).build());
        vehicles.add(v);
        return v;
    }

    private Driver driver() {
        Driver d = driverRepository.save(Driver.builder()
            .name("Concurrent " + drivers.size()).email("cc-" + System.nanoTime() + "@test.ci")
            .phone("+2250700000010").status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
        drivers.add(d);
        return d;
    }

    /** Lance les demandes ensemble et renvoie, pour chacune, la mission créée ou l'erreur. */
    private List<Object> race(List<Callable<Mission>> requests) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(requests.size());
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Object>> futures = new ArrayList<>();
            for (Callable<Mission> request : requests) {
                futures.add(pool.submit(() -> {
                    start.await();
                    try {
                        return request.call();
                    } catch (Exception e) {
                        return e;
                    }
                }));
            }
            start.countDown();
            List<Object> results = new ArrayList<>();
            for (Future<Object> f : futures) {
                results.add(f.get(60, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    private static LocalDateTime day(int d) {
        return LocalDateTime.of(2035, 1, d, 0, 0);
    }

    @Test
    @DisplayName("Huit réservations simultanées du même engin : une seule passe, les autres sont refusées")
    void sameVehicleIsBookedOnce() throws Exception {
        Vehicle v = vehicle();
        List<Callable<Mission>> requests = new ArrayList<>();
        for (int i = 0; i < REQUESTS; i++) {
            Driver d = driver();
            requests.add(() -> missionService.createMission(v.getId(), d.getId(),
                day(10), day(12), "Chantier concurrent", "Client", 1L, "tester"));
        }

        List<Object> results = race(requests);

        assertThat(results).filteredOn(r -> r instanceof Mission).hasSize(1);
        assertThat(results).filteredOn(r -> !(r instanceof Mission))
            .allSatisfy(r -> assertThat(r).isInstanceOfSatisfying(ConflictException.class,
                e -> assertThat(e.getCode()).isEqualTo("VEHICLE_OVERBOOKED")));
        assertThat(missionRepository.findAll()).filteredOn(m -> m.getVehicle().getId().equals(v.getId()))
            .hasSize(1);
    }

    @Test
    @DisplayName("Huit réservations simultanées du même opérateur sur des engins différents : une seule passe")
    void sameDriverIsBookedOnce() throws Exception {
        Driver d = driver();
        List<Callable<Mission>> requests = new ArrayList<>();
        for (int i = 0; i < REQUESTS; i++) {
            Vehicle v = vehicle();
            requests.add(() -> missionService.createMission(v.getId(), d.getId(),
                day(20), day(21), "Chantier concurrent", "Client", 1L, "tester"));
        }

        List<Object> results = race(requests);

        assertThat(results).filteredOn(r -> r instanceof Mission).hasSize(1);
        assertThat(results).filteredOn(r -> !(r instanceof Mission))
            .allSatisfy(r -> assertThat(r).isInstanceOfSatisfying(ConflictException.class,
                e -> assertThat(e.getCode()).isEqualTo("DRIVER_OVERBOOKED")));
        assertThat(missionRepository.findAll())
            .filteredOn(m -> m.getDriver() != null && m.getDriver().getId().equals(d.getId()))
            .hasSize(1);
    }
}
