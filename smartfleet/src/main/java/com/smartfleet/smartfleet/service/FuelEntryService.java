package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.CreateFuelEntryRequest;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.FuelEntry;
import com.smartfleet.smartfleet.entity.Mission;
import com.smartfleet.smartfleet.entity.MissionStatus;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.FuelEntryRepository;
import com.smartfleet.smartfleet.repository.MissionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;

/** Ravitaillements (CDC §5.5), toujours rattachés à une mission et donc à son engin. */
@Service
@RequiredArgsConstructor
@Transactional
public class FuelEntryService {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /** Du plus récent au plus ancien, d'après la date du plein. */
    private static final Comparator<FuelEntry> NEWEST_FIRST =
        Comparator.comparing(FuelEntry::getFuelDate).thenComparing(FuelEntry::getCreatedAt).reversed();

    private final FuelEntryRepository fuelEntryRepository;
    private final MissionRepository missionRepository;
    private final MissionService missionService;
    private final AuditService auditService;
    private final DuplicateGuard duplicateGuard;

    public FuelEntry recordFuel(String missionId, CreateFuelEntryRequest request, String actorId) {
        Mission mission = missionRepository.findById(missionId)
            .orElseThrow(() -> new BusinessException("MISSION_NOT_FOUND", "Mission non trouvée", 404));
        if (mission.getStatus() == MissionStatus.ANNULEE) {
            throw new BusinessException("INVALID_STATE",
                "La mission " + mission.getCode() + " est annulée : aucun plein ne peut s'y rattacher.", 409);
        }
        LocalDate date = request.getDate() == null ? LocalDate.now() : request.getDate();
        if (date.isAfter(LocalDate.now())) {
            throw new BusinessException("FUTURE_DATE", "La date du plein ne peut pas être dans le futur.", 400);
        }
        assertKmPlausible(request.getKm(), mission);

        FuelEntry fuel = FuelEntry.builder()
            .mission(mission)
            .quantity(request.getQuantity())
            .cost(request.getCost())
            .station(request.getStation().trim())
            .receiptUrl(request.getReceiptUrl())
            .fuelDate(date)
            .kmReading(request.getKm())
            .build();
        if (!Boolean.TRUE.equals(request.getConfirmDuplicate())) {
            duplicateGuard.checkFuel(fuel);
        }
        FuelEntry saved = fuelEntryRepository.save(fuel);

        auditService.log(actorId, AuditEventType.FUEL_RECORDED, "Mission", missionId, describe(saved));
        return saved;
    }

    /** Un compteur relevé pendant la mission se situe entre celui du départ et celui du retour. */
    private static void assertKmPlausible(Integer km, Mission mission) {
        if (km == null) {
            return;
        }
        if (mission.getDepartureKm() != null && km < mission.getDepartureKm()) {
            throw new BusinessException("INVALID_COUNTER", "Le kilométrage (" + km
                + " km) est inférieur à celui du départ de la mission (" + mission.getDepartureKm() + " km).", 400);
        }
        if (mission.getArrivalKm() != null && km > mission.getArrivalKm()) {
            throw new BusinessException("INVALID_COUNTER", "Le kilométrage (" + km
                + " km) dépasse celui du retour de la mission (" + mission.getArrivalKm() + " km).", 400);
        }
    }

    @Transactional(readOnly = true)
    public List<FuelEntry> list(String missionId) {
        List<FuelEntry> entries = missionId != null
            ? fuelEntryRepository.findByMission_Id(missionId)
            : fuelEntryRepository.findAll();
        return entries.stream().sorted(NEWEST_FIRST).toList();
    }

    /** Pleins des missions de l'opérateur connecté. */
    @Transactional(readOnly = true)
    public List<FuelEntry> listForDriver(String userId) {
        List<String> mine = missionService.getDriverMissions(userId).stream().map(Mission::getId).toList();
        return mine.isEmpty() ? List.of()
            : fuelEntryRepository.findByMission_IdIn(mine).stream().sorted(NEWEST_FIRST).toList();
    }

    /** Suppression d'une saisie erronée ; le journal garde la trace de ce qui a été retiré. */
    public void delete(String id, String actorId) {
        FuelEntry entry = fuelEntryRepository.findById(id)
            .orElseThrow(() -> new BusinessException("FUEL_NOT_FOUND", "Ravitaillement introuvable", 404));
        String details = "Supprimé : " + describe(entry);
        String missionId = entry.getMission().getId();
        fuelEntryRepository.delete(entry);
        auditService.log(actorId, AuditEventType.FUEL_DELETED, "Mission", missionId, details);
    }

    private static String describe(FuelEntry e) {
        return "Plein de " + e.getQuantity() + " L pour " + e.getCost() + " FCFA"
            + (e.getStation() == null || e.getStation().isBlank() ? "" : " a " + e.getStation())
            + " le " + e.getFuelDate().format(DAY)
            + (e.getKmReading() == null ? "" : " (" + e.getKmReading() + " km)");
    }
}
