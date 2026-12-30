package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.ReportFrequency;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

public final class ReportScheduleDtos {

    private ReportScheduleDtos() {
    }

    public record SaveRequest(
        @NotNull(message = "Indiquez si l'envoi est actif") Boolean enabled,
        @NotNull(message = "Choisissez un rythme d'envoi") ReportFrequency frequency,
        @NotNull @Size(max = 10, message = "10 destinataires au plus") List<String> recipients
    ) {}

    /** {@code mailReady} : le serveur a une messagerie pour envoyer. */
    public record Response(boolean enabled, ReportFrequency frequency, List<String> recipients,
                           LocalDateTime lastSentAt, String lastError, boolean mailReady) {}
}
