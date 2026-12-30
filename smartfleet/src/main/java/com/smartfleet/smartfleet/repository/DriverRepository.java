package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.Driver;
import com.smartfleet.smartfleet.entity.DriverStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface DriverRepository extends JpaRepository<Driver, String> {
    Optional<Driver> findByEmail(String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByMatriculeIgnoreCase(String matricule);

    /**
     * Fiche rattachee a un compte.
     *
     * La relation est portee par Driver.user : c'est de ce cote qu'elle se
     * cherche. Passer par User.getDriver() dependrait d'une session ouverte.
     */
    Optional<Driver> findByUserId(String userId);
    List<Driver> findByStatus(DriverStatus status);

    /** Le matricule est unique : sa recherche sert à refuser un doublon. */
    Optional<Driver> findByMatricule(String matricule);
}
