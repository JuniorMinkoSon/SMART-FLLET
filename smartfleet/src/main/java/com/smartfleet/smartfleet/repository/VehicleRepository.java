package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.entity.VehicleStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface VehicleRepository extends JpaRepository<Vehicle, String> {
    Optional<Vehicle> findByCode(String code);
    Optional<Vehicle> findByLicensePlate(String licensePlate);

    /**
     * Recherche insensible à la casse, pour le contrôle d'unicité.
     *
     * Une liste plutôt qu'un Optional : des saisies antérieures ne différant
     * que par la casse peuvent coexister, et un Optional lèverait une erreur au
     * lieu de signaler le doublon.
     */
    List<Vehicle> findAllByCodeIgnoreCase(String code);

    List<Vehicle> findAllByLicensePlateIgnoreCase(String licensePlate);

    /** Engins du parc d'un statut donné, hors engins retirés. */
    List<Vehicle> findByStatusAndArchivedAtIsNull(VehicleStatus status);

    /**
     * Parc courant : les engins retirés en sont exclus.
     *
     * C'est la liste à utiliser partout où l'on compte, affecte ou alerte. Un
     * engin retiré garde le statut HORS_SERVICE ; s'il restait dans ces listes,
     * il déclencherait une alerte d'immobilisation permanente et fausserait le
     * taux de disponibilité.
     */
    List<Vehicle> findByArchivedAtIsNull();
}
