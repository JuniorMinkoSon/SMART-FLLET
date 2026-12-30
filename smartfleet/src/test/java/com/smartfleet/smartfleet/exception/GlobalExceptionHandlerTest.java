package com.smartfleet.smartfleet.exception;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Une contrainte refusée par la base ne doit pas passer pour un conflit
 * passager : c'est ainsi qu'une base en retard sur le code refusait le rôle DG
 * en répondant « réessayez » (RAPPORT_TESTS.md, module 7, I16).
 */
class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void aDuplicateValueIsAConflictToRetry() {
        var duplicate = new DataIntegrityViolationException("doublon",
            new SQLException("duplicate key value", "23505"));

        var response = handler.handleIntegrityViolation(duplicate);

        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getBody().getCode()).isEqualTo("CONCURRENT_UPDATE");
    }

    @Test
    void anyOtherRefusedConstraintIsAServerError() {
        var refused = new DataIntegrityViolationException("contrainte",
            new SQLException("violates check constraint \"users_role_check\"", "23514"));

        var response = handler.handleIntegrityViolation(refused);

        assertThat(response.getStatusCode().value()).isEqualTo(500);
        assertThat(response.getBody().getCode()).isEqualTo("INTERNAL_ERROR");
    }
}
