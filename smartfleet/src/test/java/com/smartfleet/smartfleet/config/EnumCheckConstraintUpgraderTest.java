package com.smartfleet.smartfleet.config;

import com.smartfleet.smartfleet.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Mise à jour d'une base créée par une version antérieure (branche main) :
 * contraintes d'énumération périmées et erreur renvoyée quand l'une d'elles
 * refuse une écriture. L'essai de bout en bout sur PostgreSQL 16 est décrit
 * dans RAPPORT_TESTS.md (module 7, I15).
 */
class EnumCheckConstraintUpgraderTest {

    /** Définition telle que PostgreSQL la rend pour la base créée par main. */
    private static final String OLD_ROLE_CHECK = "CHECK (((role)::text = ANY ((ARRAY["
        + "'ADMIN'::character varying, 'GESTIONNAIRE'::character varying, "
        + "'CONDUCTEUR'::character varying])::text[])))";

    @Test
    void addsTheMissingValueToAnOutdatedConstraint() {
        assertThat(EnumCheckConstraintUpgrader.allowedValues(OLD_ROLE_CHECK,
            List.of("ADMIN", "GESTIONNAIRE", "CONDUCTEUR", "DG")))
            .containsExactly("ADMIN", "GESTIONNAIRE", "CONDUCTEUR", "DG");
    }

    @Test
    void leavesAnUpToDateConstraintAlone() {
        assertThat(EnumCheckConstraintUpgrader.allowedValues(OLD_ROLE_CHECK,
            List.of("ADMIN", "GESTIONNAIRE", "CONDUCTEUR"))).isEmpty();
    }

    @Test
    void keepsValuesThatRowsMayStillCarry() {
        assertThat(EnumCheckConstraintUpgrader.allowedValues(OLD_ROLE_CHECK, List.of("ADMIN", "DG")))
            .containsExactly("ADMIN", "DG", "GESTIONNAIRE", "CONDUCTEUR");
    }

    @Test
    void ignoresConstraintsThatListNoText() {
        assertThat(EnumCheckConstraintUpgrader.allowedValues("CHECK ((km >= 0))", List.of("A"))).isEmpty();
    }

    @Test
    void findsTheConstraintOfTheColumn() {
        assertThat(EnumCheckConstraintUpgrader.concerns(OLD_ROLE_CHECK, "role")).isTrue();
        assertThat(EnumCheckConstraintUpgrader.concerns(OLD_ROLE_CHECK, "status")).isFalse();
    }

    @Test
    void onlyADuplicateValueIsReportedAsAConflictToRetry() {
        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        var duplicate = new DataIntegrityViolationException("doublon",
            new SQLException("duplicate key value", "23505"));
        var refused = new DataIntegrityViolationException("contrainte",
            new SQLException("violates check constraint \"users_role_check\"", "23514"));

        assertThat(handler.handleIntegrityViolation(duplicate).getStatusCode().value()).isEqualTo(409);
        assertThat(handler.handleIntegrityViolation(duplicate).getBody().getCode()).isEqualTo("CONCURRENT_UPDATE");
        assertThat(handler.handleIntegrityViolation(refused).getStatusCode().value()).isEqualTo(500);
        assertThat(handler.handleIntegrityViolation(refused).getBody().getCode()).isEqualTo("INTERNAL_ERROR");
    }
}
