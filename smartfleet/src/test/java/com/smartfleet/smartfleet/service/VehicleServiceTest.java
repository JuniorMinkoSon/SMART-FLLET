package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.ArchiveVehicleRequest;
import com.smartfleet.smartfleet.dto.CreateVehicleRequest;
import com.smartfleet.smartfleet.dto.UpdateVehicleRequest;
import com.smartfleet.smartfleet.dto.VehicleResponse;
import com.smartfleet.smartfleet.entity.*;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.DriverRepository;
import com.smartfleet.smartfleet.repository.MaintenanceRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Parc d'engins — tests d'intégration sur la vraie base (H2).
 *
 * Chaque test tourne dans une transaction annulée à la fin : les codes
 * « TST-… » n'entrent pas en collision avec le jeu de démonstration.
 */
@SpringBootTest
@Transactional
class VehicleServiceTest {

    private static final String ACTOR = "test-actor";

    @Autowired VehicleService vehicleService;
    @Autowired MissionService missionService;
    @Autowired VehicleRepository vehicleRepository;
    @Autowired MissionRepository missionRepository;
    @Autowired MaintenanceRepository maintenanceRepository;
    @Autowired DriverRepository driverRepository;

    /* ------------------------------------------------------------------ */
    /*  Jeux de données                                                    */
    /* ------------------------------------------------------------------ */

    private CreateVehicleRequest internal(String code, String plate) {
        CreateVehicleRequest r = new CreateVehicleRequest();
        r.setCode(code);
        r.setType("Pelle");
        r.setLicensePlate(plate);
        r.setName("Pelle Komatsu 210");
        r.setBrand("Komatsu");
        r.setModel("PC210");
        r.setManufactureYear(2019);
        r.setSite("Chantier Bingerville");
        r.setInitialKm(12_000);
        r.setInitialEngineHours(4_820);
        r.setFuelLevel(80);
        return r;
    }

    private CreateVehicleRequest external(String code, String plate) {
        CreateVehicleRequest r = internal(code, plate);
        r.setOwnership(VehicleOwnership.EXTERNE);
        r.setOwnerCompany("Loxam CI");
        r.setContractReference("LOX-2026-118");
        r.setContractStartDate(LocalDate.of(2026, 9, 1));
        r.setContractEndDate(LocalDate.of(2026, 12, 31));
        r.setRentalRate(150_000L);
        r.setRentalRateUnit(RentalRateUnit.JOUR);
        r.setFuelPaidBy(ChargeBearer.ENTREPRISE);
        r.setMaintenancePaidBy(ChargeBearer.PRESTATAIRE);
        return r;
    }

    /** Recopie la partie descriptive d'une fiche, pour simuler un formulaire d'édition. */
    private UpdateVehicleRequest edit(VehicleResponse v) {
        UpdateVehicleRequest r = new UpdateVehicleRequest();
        r.setCode(v.getCode());
        r.setType(v.getType());
        r.setLicensePlate(v.getPlate());
        r.setName(v.getName());
        r.setOwnership(VehicleOwnership.valueOf(v.getOwnership()));
        r.setOwnerCompany(v.getOwnerCompany());
        return r;
    }

    private Driver driver() {
        return driverRepository.save(Driver.builder()
            .name("Conducteur Test").email("drv-" + System.nanoTime() + "@test.ci")
            .phone("+2250700000009").status(DriverStatus.DISPONIBLE)
            .skills("[\"Pelle\"]").licenseType("C").vehicleCategories("[\"Pelle\"]").build());
    }

    private Mission openMission(String vehicleId) {
        return missionService.createMission(vehicleId, driver().getId(),
            LocalDateTime.of(2026, 10, 1, 8, 0), LocalDateTime.of(2026, 10, 5, 18, 0),
            "Chantier test", "Client test", 1_000_000L, ACTOR);
    }

    private void close(Mission mission) {
        mission.setStatus(MissionStatus.CLOTUREE);
        missionRepository.save(mission);
        Vehicle v = vehicleRepository.findById(mission.getVehicle().getId()).orElseThrow();
        v.setStatus(VehicleStatus.DISPONIBLE);
        vehicleRepository.save(v);
    }

    private static String codeOf(Throwable t) {
        return ((BusinessException) t).getCode();
    }

    /* ------------------------------------------------------------------ */
    /*  Création                                                           */
    /* ------------------------------------------------------------------ */

    @Nested
    @DisplayName("Création")
    class Creation {

        @Test
        @DisplayName("Toute la fiche est enregistrée, pas seulement code, type et plaque")
        void ficheComplete() {
            VehicleResponse v = vehicleService.createVehicle(external("TST-001", "CI-TST-001"), ACTOR);

            assertThat(v.getName()).isEqualTo("Pelle Komatsu 210");
            assertThat(v.getBrand()).isEqualTo("Komatsu");
            assertThat(v.getModel()).isEqualTo("PC210");
            assertThat(v.getManufactureYear()).isEqualTo(2019);
            assertThat(v.getSite()).isEqualTo("Chantier Bingerville");
            assertThat(v.getOwnership()).isEqualTo("EXTERNE");
            assertThat(v.getOwnerCompany()).isEqualTo("Loxam CI");
            assertThat(v.getContractReference()).isEqualTo("LOX-2026-118");
            assertThat(v.getContractStartDate()).isEqualTo(LocalDate.of(2026, 9, 1));
            assertThat(v.getContractEndDate()).isEqualTo(LocalDate.of(2026, 12, 31));
            assertThat(v.getRentalRate()).isEqualTo(150_000L);
            assertThat(v.getRentalRateUnit()).isEqualTo("JOUR");
            assertThat(v.getFuelPaidBy()).isEqualTo("ENTREPRISE");
            assertThat(v.getMaintenancePaidBy()).isEqualTo("PRESTATAIRE");
        }

        @Test
        @DisplayName("Les compteurs d'entrée deviennent les compteurs courants")
        void compteursEntree() {
            VehicleResponse v = vehicleService.createVehicle(internal("TST-002", "CI-TST-002"), ACTOR);

            assertThat(v.getInitialKm()).isEqualTo(12_000);
            assertThat(v.getKm()).isEqualTo(12_000);
            assertThat(v.getInitialEngineHours()).isEqualTo(4_820);
            assertThat(v.getEngineHours()).isEqualTo(4_820);
            assertThat(v.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
            assertThat(v.isArchived()).isFalse();
        }

        @Test
        @DisplayName("Code et plaque normalisés : la casse ne crée pas de doublon")
        void normalisation() {
            VehicleResponse v = vehicleService.createVehicle(internal("  tst-003 ", "ci  tst  003"), ACTOR);
            assertThat(v.getCode()).isEqualTo("TST-003");
            assertThat(v.getPlate()).isEqualTo("CI TST 003");

            assertThatThrownBy(() -> vehicleService.createVehicle(internal("Tst-003", "CI-OTHER-1"), ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_CODE_EXISTS"));
            assertThatThrownBy(() -> vehicleService.createVehicle(internal("TST-OTHER", "ci tst 003"), ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_PLATE_EXISTS"))
                .hasMessageContaining("TST-003");
        }

        @Test
        @DisplayName("Un engin externe sans prestataire est refusé")
        void externeSansPrestataire() {
            CreateVehicleRequest r = external("TST-004", "CI-TST-004");
            r.setOwnerCompany("   ");

            assertThatThrownBy(() -> vehicleService.createVehicle(r, ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_PROVIDER_REQUIRED"));
        }

        @Test
        @DisplayName("Une location qui finit avant de commencer est refusée")
        void datesInversees() {
            CreateVehicleRequest r = external("TST-005", "CI-TST-005");
            r.setContractEndDate(LocalDate.of(2026, 8, 1));

            assertThatThrownBy(() -> vehicleService.createVehicle(r, ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_CONTRACT_DATES_INVALID"));
        }

        @Test
        @DisplayName("Un tarif sans unité est refusé : jour ou heure change tout")
        void tarifSansUnite() {
            CreateVehicleRequest r = external("TST-006", "CI-TST-006");
            r.setRentalRateUnit(null);

            assertThatThrownBy(() -> vehicleService.createVehicle(r, ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_RATE_UNIT_REQUIRED"));
        }

        @Test
        @DisplayName("Les champs de location envoyés pour un engin interne sont ignorés")
        void interneSansContrat() {
            CreateVehicleRequest r = external("TST-007", "CI-TST-007");
            r.setOwnership(VehicleOwnership.INTERNE);

            VehicleResponse v = vehicleService.createVehicle(r, ACTOR);
            assertThat(v.getOwnerCompany()).isNull();
            assertThat(v.getRentalRate()).isNull();
            assertThat(v.getContractEndDate()).isNull();
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Modification                                                       */
    /* ------------------------------------------------------------------ */

    @Nested
    @DisplayName("Modification")
    class Modification {

        @Test
        @DisplayName("La fiche se modifie sans toucher aux compteurs ni au statut")
        void ficheModifiee() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-010", "CI-TST-010"), ACTOR);

            UpdateVehicleRequest r = edit(created);
            r.setName("Pelle Komatsu 210 LC");
            r.setSite("Chantier Yopougon");
            r.setCondition("MOYEN");

            VehicleResponse updated = vehicleService.updateVehicle(created.getId(), r, ACTOR);
            assertThat(updated.getName()).isEqualTo("Pelle Komatsu 210 LC");
            assertThat(updated.getSite()).isEqualTo("Chantier Yopougon");
            assertThat(updated.getCondition()).isEqualTo("Moyen");
            assertThat(updated.getKm()).isEqualTo(12_000);
            assertThat(updated.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
        }

        @Test
        @DisplayName("Un engin peut garder son propre code et sa propre plaque")
        void memeCodeAutorise() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-011", "CI-TST-011"), ACTOR);
            UpdateVehicleRequest r = edit(created);
            r.setCode("tst-011");

            assertThat(vehicleService.updateVehicle(created.getId(), r, ACTOR).getCode()).isEqualTo("TST-011");
        }

        @Test
        @DisplayName("Repasser un engin en interne efface son contrat de location")
        void passageEnInterne() {
            VehicleResponse created = vehicleService.createVehicle(external("TST-012", "CI-TST-012"), ACTOR);
            UpdateVehicleRequest r = edit(created);
            r.setOwnership(VehicleOwnership.INTERNE);

            VehicleResponse updated = vehicleService.updateVehicle(created.getId(), r, ACTOR);
            assertThat(updated.getOwnership()).isEqualTo("INTERNE");
            assertThat(updated.getOwnerCompany()).isNull();
            assertThat(updated.getContractReference()).isNull();
            assertThat(updated.getFuelPaidBy()).isNull();
        }

        @Test
        @DisplayName("Le type ne change pas sous une mission engagée")
        void typeVerrouilleEnMission() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-013", "CI-TST-013"), ACTOR);
            openMission(created.getId());

            UpdateVehicleRequest r = edit(created);
            r.setType("Bulldozer");

            assertThatThrownBy(() -> vehicleService.updateVehicle(created.getId(), r, ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_IN_USE"));
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Retrait du parc                                                    */
    /* ------------------------------------------------------------------ */

    @Nested
    @DisplayName("Retrait du parc")
    class Retrait {

        @Test
        @DisplayName("Un engin retiré sort du parc courant mais reste consultable")
        void retrait() {
            VehicleResponse created = vehicleService.createVehicle(external("TST-020", "CI-TST-020"), ACTOR);

            VehicleResponse archived = vehicleService.archiveVehicle(created.getId(),
                new ArchiveVehicleRequest("Fin de location", 12_450, 4_900), ACTOR);

            assertThat(archived.isArchived()).isTrue();
            assertThat(archived.getStatus()).isEqualTo(VehicleStatus.HORS_SERVICE);
            assertThat(archived.getExitKm()).isEqualTo(12_450);
            assertThat(archived.getExitEngineHours()).isEqualTo(4_900);
            assertThat(archived.getKm()).isEqualTo(12_450);
            assertThat(archived.getArchiveReason()).isEqualTo("Fin de location");

            assertThat(vehicleService.getAllVehicles(false))
                .extracting(VehicleResponse::getId).doesNotContain(created.getId());
            assertThat(vehicleService.getAvailableVehicles())
                .extracting(VehicleResponse::getId).doesNotContain(created.getId());
            assertThat(vehicleService.getAllVehicles(true))
                .extracting(VehicleResponse::getId).contains(created.getId());
        }

        @Test
        @DisplayName("Sans relevé de sortie, les compteurs courants sont repris")
        void sansReleve() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-021", "CI-TST-021"), ACTOR);

            VehicleResponse archived = vehicleService.archiveVehicle(created.getId(), null, ACTOR);
            assertThat(archived.getExitKm()).isEqualTo(12_000);
            assertThat(archived.getExitEngineHours()).isEqualTo(4_820);
        }

        @Test
        @DisplayName("Un compteur de sortie ne peut pas reculer")
        void compteurQuiRecule() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-022", "CI-TST-022"), ACTOR);

            assertThatThrownBy(() -> vehicleService.archiveVehicle(created.getId(),
                    new ArchiveVehicleRequest(null, 11_000, null), ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_COUNTER_BACKWARDS"));
        }

        @Test
        @DisplayName("Refusé tant qu'une mission n'est pas clôturée")
        void missionOuverte() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-023", "CI-TST-023"), ACTOR);
            openMission(created.getId());

            assertThatThrownBy(() -> vehicleService.archiveVehicle(created.getId(), null, ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_IN_USE"));
        }

        @Test
        @DisplayName("Refusé tant qu'une intervention d'atelier est ouverte")
        void atelierOuvert() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-024", "CI-TST-024"), ACTOR);
            maintenanceRepository.save(Maintenance.builder()
                .vehicle(vehicleRepository.findById(created.getId()).orElseThrow())
                .description("Vidange").status(MaintenanceStatus.PLANIFIEE).build());

            assertThatThrownBy(() -> vehicleService.archiveVehicle(created.getId(), null, ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_IN_WORKSHOP"));
        }

        @Test
        @DisplayName("Un engin retiré ne peut plus être affecté à une mission")
        void plusAffectable() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-025", "CI-TST-025"), ACTOR);
            vehicleService.archiveVehicle(created.getId(), null, ACTOR);

            assertThatThrownBy(() -> openMission(created.getId()))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_ARCHIVED"));
        }

        @Test
        @DisplayName("Sa fiche est verrouillée tant qu'il est retiré")
        void ficheVerrouillee() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-026", "CI-TST-026"), ACTOR);
            vehicleService.archiveVehicle(created.getId(), null, ACTOR);

            assertThatThrownBy(() -> vehicleService.updateVehicle(created.getId(), edit(created), ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_ARCHIVED"));
        }

        @Test
        @DisplayName("La remise au parc le rend de nouveau disponible")
        void remiseAuParc() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-027", "CI-TST-027"), ACTOR);
            vehicleService.archiveVehicle(created.getId(), null, ACTOR);

            VehicleResponse restored = vehicleService.restoreVehicle(created.getId(), ACTOR);
            assertThat(restored.isArchived()).isFalse();
            assertThat(restored.getStatus()).isEqualTo(VehicleStatus.DISPONIBLE);
            assertThat(restored.getExitKm()).isNull();
            assertThat(vehicleService.getAllVehicles(false))
                .extracting(VehicleResponse::getId).contains(created.getId());
        }

        @Test
        @DisplayName("Le doublon avec un engin retiré est signalé comme tel")
        void doublonAvecRetire() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-028", "CI-TST-028"), ACTOR);
            vehicleService.archiveVehicle(created.getId(), null, ACTOR);

            assertThatThrownBy(() -> vehicleService.createVehicle(internal("TST-028", "CI-NEW-028"), ACTOR))
                .hasMessageContaining("retiré du parc");
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Suppression                                                        */
    /* ------------------------------------------------------------------ */

    @Nested
    @DisplayName("Suppression définitive")
    class Suppression {

        @Test
        @DisplayName("Une fiche sans historique se supprime")
        void sansHistorique() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-030", "CI-TST-030"), ACTOR);

            vehicleService.deleteVehicle(created.getId(), ACTOR);
            assertThat(vehicleRepository.findById(created.getId())).isEmpty();
        }

        @Test
        @DisplayName("Un engin qui a travaillé ne se supprime pas, même mission clôturée")
        void avecHistorique() {
            VehicleResponse created = vehicleService.createVehicle(internal("TST-031", "CI-TST-031"), ACTOR);
            close(openMission(created.getId()));

            assertThatThrownBy(() -> vehicleService.deleteVehicle(created.getId(), ACTOR))
                .satisfies(e -> assertThat(codeOf(e)).isEqualTo("VEHICLE_HAS_HISTORY"))
                .hasMessageContaining("1 mission")
                .hasMessageContaining("retirez-le du parc");
            assertThat(vehicleRepository.findById(created.getId())).isPresent();
        }
    }
}
