package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.service.RentalService.Outing;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RentalUsageTest {

    private static final LocalDate FROM = LocalDate.of(2026, 3, 1);
    private static final LocalDate TO = LocalDate.of(2026, 3, 31);

    private static Outing out(int m1, int d1, int m2, int d2, Integer hours) {
        return new Outing(LocalDate.of(2026, m1, d1), LocalDate.of(2026, m2, d2), hours);
    }

    @Test
    @DisplayName("Jours : bornes coupées à la période, un jour partagé compte une fois")
    void jours() {
        assertEquals(3, RentalService.daysUsed(List.of(out(3, 10, 3, 12, 5)), FROM, TO));
        assertEquals(2, RentalService.daysUsed(List.of(out(2, 20, 3, 2, 5)), FROM, TO));
        assertEquals(5, RentalService.daysUsed(List.of(out(3, 10, 3, 12, 5), out(3, 12, 3, 14, 5)), FROM, TO));
        assertEquals(0, RentalService.daysUsed(List.of(out(4, 1, 4, 2, 5)), FROM, TO));
    }

    @Test
    @DisplayName("Heures : comptées une seule fois, dans la période du retour")
    void heures() {
        List<Outing> straddling = List.of(out(2, 27, 3, 2, 30), out(3, 30, 4, 2, 12), out(3, 5, 3, 5, null));
        assertEquals(30, RentalService.hoursUsed(straddling, FROM, TO));
        assertEquals(12, RentalService.hoursUsed(straddling, TO.plusDays(1), TO.plusDays(30)));
    }
}
