package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.CostReportResponse;
import com.smartfleet.smartfleet.dto.ReportScheduleDtos;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.ReportFrequency;
import com.smartfleet.smartfleet.entity.ReportSchedule;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.ReportScheduleRepository;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Envoi automatique du rapport par mail, chaque lundi ou chaque premier du mois
 * (CDC §6). Le passage a lieu toutes les heures en journée : un serveur éteint
 * ou une messagerie en panne à 7 h retarde l'envoi sans le faire sauter.
 *
 * <p>Pas de transaction autour de l'envoi : elle garderait une connexion à la
 * base ouverte le temps que le serveur de messagerie réponde.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ReportScheduleService {

    private static final Pattern EMAIL = Pattern.compile("[^\\s@,;<>]+@[^\\s@,;<>]+\\.[^\\s@,;<>]+");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    private final ReportScheduleRepository repository;
    private final CostReportService costReportService;
    private final ReportService reportService;
    private final AuditService auditService;
    private final ObjectProvider<JavaMailSender> mailSender;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${app.mail.from:}")
    private String from;

    public ReportScheduleDtos.Response get() {
        return view(current());
    }

    public ReportScheduleDtos.Response save(ReportScheduleDtos.SaveRequest request, String actorId) {
        List<String> recipients = request.recipients().stream()
            .map(r -> r == null ? "" : r.trim().toLowerCase(Locale.ROOT)).filter(r -> !r.isEmpty()).distinct().toList();
        for (String r : recipients) {
            if (r.length() > 90 || !EMAIL.matcher(r).matches()) {
                throw new BusinessException("REPORT_RECIPIENT_INVALID", "Adresse mail incorrecte : " + r, 400);
            }
        }
        if (request.enabled() && recipients.isEmpty()) {
            throw new BusinessException("REPORT_RECIPIENT_REQUIRED", "Indiquez au moins un destinataire.", 400);
        }
        ReportSchedule s = current();
        if (request.enabled() && (!s.isEnabled() || s.getFrequency() != request.frequency())) {
            // Le premier envoi porte sur la période en cours, une fois terminée.
            s.setLastPeriodEnd(request.frequency().lastPeriodEnd(LocalDate.now(GpsService.ZONE)));
        }
        s.setEnabled(request.enabled());
        s.setFrequency(request.frequency());
        s.setRecipients(String.join(",", recipients));
        s.setLastError(null);
        repository.save(s);
        auditService.log(actorId, AuditEventType.REPORT_SCHEDULE_CHANGED, "Report", ReportSchedule.ID,
            (s.isEnabled() ? "Envoi " + s.getFrequency().name().toLowerCase(Locale.ROOT) : "Envoi arrêté")
                + " des rapports" + (recipients.isEmpty() ? "" : " à " + String.join(", ", recipients)));
        return view(s);
    }

    /** Envoi immédiat de la dernière période terminée, sans toucher au calendrier. */
    public ReportScheduleDtos.Response sendNow() {
        ReportSchedule s = current();
        if (s.recipientList().isEmpty()) {
            throw new BusinessException("REPORT_RECIPIENT_REQUIRED", "Enregistrez d'abord un destinataire.", 409);
        }
        String error = trySend(s, s.getFrequency().lastPeriodEnd(LocalDate.now(GpsService.ZONE)));
        repository.save(s);
        if (error != null) {
            throw new BusinessException("REPORT_NOT_SENT", error, 409);
        }
        return view(s);
    }

    @Scheduled(cron = "0 0 7-20 * * *", zone = "Africa/Abidjan")
    public void sendDue() {
        sendDue(LocalDate.now(GpsService.ZONE));
    }

    void sendDue(LocalDate today) {
        ReportSchedule s = current();
        LocalDate end = s.getFrequency().lastPeriodEnd(today);
        if (!s.isEnabled() || (s.getLastPeriodEnd() != null && !s.getLastPeriodEnd().isBefore(end))) {
            return;
        }
        if (trySend(s, end) == null) {
            s.setLastPeriodEnd(end);
        }
        repository.save(s);
    }

    /* ------------------------------------------------------------------------ */

    /** @return le motif de l'échec, ou null si le mail est parti */
    private String trySend(ReportSchedule s, LocalDate end) {
        String error = null;
        try {
            send(s, end);
            s.setLastSentAt(LocalDateTime.now());
        } catch (MailException | MessagingException e) {
            log.warn("Rapport du {} non envoyé", end, e);
            error = "La messagerie a refusé l'envoi. Vérifiez son réglage et les adresses, puis réessayez.";
        } catch (IllegalStateException e) {
            error = e.getMessage();
        }
        s.setLastError(error);
        return error;
    }

    private void send(ReportSchedule s, LocalDate end) throws MessagingException {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || !mailReady()) {
            throw new IllegalStateException("Aucune messagerie n'est réglée sur le serveur (MAIL_HOST, MAIL_FROM).");
        }
        LocalDate start = s.getFrequency().periodStart(end);
        String period = "du " + DAY.format(start) + " au " + DAY.format(end);
        CostReportResponse costs = costReportService.build(start, end);

        MimeMessage message = sender.createMimeMessage();
        MimeMessageHelper mail = new MimeMessageHelper(message, true, "UTF-8");
        mail.setFrom(from);
        mail.setTo(s.recipientList().toArray(String[]::new));
        mail.setSubject("SmartFleet : rapport " + period);
        mail.setText("""
            Bonjour,

            Voici le rapport SmartFleet %s.

            Carburant : %s FCFA
            Dépenses : %s FCFA
            Atelier : %s FCFA
            Coût d'exploitation : %s FCFA

            Le détail par engin, par chantier et par mission est dans le fichier Excel joint.
            """.formatted(period, amount(costs.getTotals().getFuel()), amount(costs.getTotals().getExpenses()),
            amount(costs.getTotals().getWorkshop()), amount(costs.getTotals().getTotal())));
        mail.addAttachment("rapport-smartfleet-" + start + "-" + end + ".xlsx",
            new ByteArrayResource(ReportWorkbook.build(period, costs, reportService.buildReport())), XLSX);
        sender.send(message);
    }

    private static String amount(long value) {
        return String.format(Locale.US, "%,d", value).replace(',', ' ');
    }

    private boolean mailReady() {
        return !mailHost.isBlank() && !from.isBlank();
    }

    private ReportSchedule current() {
        return repository.findById(ReportSchedule.ID).orElseGet(() -> ReportSchedule.builder()
            .id(ReportSchedule.ID).frequency(ReportFrequency.HEBDOMADAIRE).recipients("").build());
    }

    private ReportScheduleDtos.Response view(ReportSchedule s) {
        return new ReportScheduleDtos.Response(s.isEnabled(), s.getFrequency(), s.recipientList(),
            s.getLastSentAt(), s.getLastError(), mailReady());
    }
}
