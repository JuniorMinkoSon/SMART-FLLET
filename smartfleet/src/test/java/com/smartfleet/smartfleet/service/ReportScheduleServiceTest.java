package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.ReportScheduleDtos;
import com.smartfleet.smartfleet.entity.ReportFrequency;
import com.smartfleet.smartfleet.entity.ReportSchedule;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.ReportScheduleRepository;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.util.List;
import java.util.zip.ZipFile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Envoi automatique des rapports (CDC §6). */
@SpringBootTest(properties = {"spring.mail.host=smtp.test", "app.mail.from=flotte@exemple.ci",
    "management.health.mail.enabled=false",
    "spring.datasource.url=jdbc:h2:mem:smartfleet-rapports;DB_CLOSE_DELAY=-1;MODE=MySQL"})
class ReportScheduleServiceTest {

    @Autowired ReportScheduleService service;
    @Autowired ReportScheduleRepository repository;
    @MockitoBean JavaMailSender mail;

    private static final LocalDate MONDAY = LocalDate.of(2027, 1, 11);

    @BeforeEach
    void setUp() {
        repository.deleteAll();
        when(mail.createMimeMessage()).thenAnswer(i -> new MimeMessage((Session) null));
    }

    @AfterEach
    void clean() {
        repository.deleteAll();
    }

    private void schedule(LocalDate lastPeriodEnd) {
        service.save(new ReportScheduleDtos.SaveRequest(true, ReportFrequency.HEBDOMADAIRE,
            List.of("DG@exemple.ci ", "dg@exemple.ci")), "t");
        ReportSchedule s = repository.findById(ReportSchedule.ID).orElseThrow();
        s.setLastPeriodEnd(lastPeriodEnd);
        repository.save(s);
    }

    @Test
    @DisplayName("Périodes : la semaine ou le mois terminé, jamais celui en cours")
    void periodes() {
        assertThat(ReportFrequency.HEBDOMADAIRE.lastPeriodEnd(MONDAY)).isEqualTo("2027-01-10");
        assertThat(ReportFrequency.HEBDOMADAIRE.lastPeriodEnd(LocalDate.of(2027, 1, 10))).isEqualTo("2027-01-03");
        assertThat(ReportFrequency.HEBDOMADAIRE.periodStart(LocalDate.of(2027, 1, 10))).isEqualTo("2027-01-04");
        assertThat(ReportFrequency.MENSUEL.lastPeriodEnd(LocalDate.of(2027, 3, 1))).isEqualTo("2027-02-28");
        assertThat(ReportFrequency.MENSUEL.periodStart(LocalDate.of(2027, 2, 28))).isEqualTo("2027-02-01");
    }

    @Test
    @DisplayName("Chaque période part une seule fois, à chaque adresse une fois, avec son fichier Excel")
    void envoiUnique() throws Exception {
        schedule(LocalDate.of(2027, 1, 3));
        service.sendDue(MONDAY);
        service.sendDue(MONDAY);
        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mail, times(1)).send(sent.capture());
        MimeMessage message = sent.getValue();
        message.saveChanges();
        assertThat(message.getAllRecipients()).hasSize(1);
        assertThat(message.getSubject()).contains("du 04/01/2027 au 10/01/2027");
        var file = ((MimeMultipart) message.getContent()).getBodyPart(1);
        assertThat(file.getFileName()).isEqualTo("rapport-smartfleet-2027-01-04-2027-01-10.xlsx");
        Path saved = Files.createTempFile("rapport", ".xlsx");
        long sheets;
        try (var in = file.getInputStream()) {
            Files.copy(in, saved, StandardCopyOption.REPLACE_EXISTING);
        }
        try (ZipFile zip = new ZipFile(saved.toFile())) {
            sheets = zip.stream().filter(e -> e.getName().startsWith("xl/worksheets/sheet")).count();
        } finally {
            Files.delete(saved);
        }
        assertThat(sheets).isEqualTo(4);
    }

    @Test
    @DisplayName("Messagerie en panne : l'échec est affiché et l'envoi repris au passage suivant")
    void reprise() {
        schedule(LocalDate.of(2027, 1, 3));
        doThrow(new MailSendException("panne")).doNothing().when(mail).send(any(MimeMessage.class));
        service.sendDue(MONDAY);
        assertThat(service.get().lastError()).contains("messagerie");
        service.sendDue(MONDAY);
        assertThat(service.get().lastError()).isNull();
        assertThat(service.get().lastSentAt()).isNotNull();
        verify(mail, times(2)).send(any(MimeMessage.class));
    }

    @Test
    @DisplayName("Activer n'envoie pas les périodes passées ; arrêté, rien ne part")
    void activation() {
        service.save(new ReportScheduleDtos.SaveRequest(true, ReportFrequency.MENSUEL, List.of("a@b.ci")), "t");
        service.sendDue();
        service.save(new ReportScheduleDtos.SaveRequest(false, ReportFrequency.MENSUEL, List.of("a@b.ci")), "t");
        service.sendDue(LocalDate.now().plusMonths(2));
        verify(mail, never()).send(any(MimeMessage.class));
    }

    @Test
    @DisplayName("Adresse incorrecte ou absente refusée")
    void adresses() {
        for (List<String> bad : List.of(List.<String>of(), List.of("pas-une-adresse"), List.of("a@b.ci\nBcc: x@y.ci"))) {
            assertThatThrownBy(() -> service.save(
                new ReportScheduleDtos.SaveRequest(true, ReportFrequency.MENSUEL, bad), "t"))
                .isInstanceOf(BusinessException.class);
        }
    }
}
