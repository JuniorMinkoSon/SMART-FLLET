package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.GpsDtos;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.GpsPosition;
import com.smartfleet.smartfleet.entity.GpsTracker;
import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.GpsPositionRepository;
import com.smartfleet.smartfleet.repository.GpsTrackerRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Suivi GPS des engins (CDC §6) : position, trajet du jour, temps d'arrêt, zone.
 *
 * <p>Les boîtiers parlent des dizaines de protocoles différents. Traccar, un
 * serveur libre, les comprend et transmet chaque point ici dans un format
 * unique : changer de marque de boîtier ne change rien à SmartFleet.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class GpsService {

    static final ZoneId ZONE = ZoneId.of("Africa/Abidjan");

    /** Les déplacements d'un engin sont aussi ceux d'une personne : on ne les garde pas indéfiniment. */
    static final int KEEP_DAYS = 90;

    /** En dessous, l'engin est à l'arrêt : un GPS immobile dérive toujours de quelques mètres. */
    private static final double MOVING_KMH = 3;

    private static final double KNOT_KMH = 1.852;

    private static final int MAX_UNKNOWN = 50;

    private final GpsTrackerRepository trackerRepository;
    private final GpsPositionRepository positionRepository;
    private final VehicleRepository vehicleRepository;
    private final AuditService auditService;

    /** Partagé avec Traccar. Vide : le suivi GPS est éteint. */
    @Value("${app.gps.token:}")
    private String token;

    /** Boîtiers qui émettent sans engin, proposés à l'écran. En mémoire : ils émettront de nouveau. */
    private final Map<String, Instant> unknown = new ConcurrentHashMap<>();

    /* ---------------------------------------------------------------- Réception */

    public void receive(String givenToken, GpsDtos.Report report) {
        if (token.isBlank() || givenToken == null || !MessageDigest.isEqual(
            token.getBytes(StandardCharsets.UTF_8), givenToken.getBytes(StandardCharsets.UTF_8))) {
            throw new BusinessException("GPS_TOKEN_INVALID", "Jeton GPS absent ou incorrect.", 401);
        }
        if (report.device() == null || report.device().uniqueId() == null || !usable(report.position())) {
            // Refuser ferait renvoyer sans fin un point qui ne sera jamais bon.
            return;
        }
        String deviceId = report.device().uniqueId().trim();
        Instant now = Instant.now();
        GpsTracker tracker = trackerRepository.findByDeviceIdIgnoreCase(deviceId).orElse(null);
        if (tracker == null) {
            if (!deviceId.isEmpty() && deviceId.length() <= 100
                && (unknown.size() < MAX_UNKNOWN || unknown.containsKey(deviceId))) {
                unknown.put(deviceId, now);
            }
            return;
        }
        GpsDtos.Position p = report.position();
        Instant at = p.fixTime().toInstant().truncatedTo(ChronoUnit.MILLIS);
        if (at.isAfter(now.plus(Duration.ofMinutes(10))) || at.isBefore(now.minus(Duration.ofDays(KEEP_DAYS)))
            || positionRepository.existsByVehicle_IdAndRecordedAt(tracker.getVehicle().getId(), at)) {
            return;
        }
        double speed = p.speed() == null ? 0 : Math.max(0, p.speed() * KNOT_KMH);
        positionRepository.save(GpsPosition.builder().vehicle(tracker.getVehicle()).recordedAt(at)
            .latitude(p.latitude()).longitude(p.longitude()).speed(speed).build());
        trackerRepository.moveTo(tracker.getId(), p.latitude(), p.longitude(), speed, at);
    }

    /** Un boîtier qui cherche encore ses satellites envoie un point invalide, souvent 0/0. */
    private static boolean usable(GpsDtos.Position p) {
        return p != null && p.latitude() != null && p.longitude() != null && p.fixTime() != null
            && !Boolean.FALSE.equals(p.valid())
            && Math.abs(p.latitude()) <= 90 && Math.abs(p.longitude()) <= 180
            && (p.latitude() != 0 || p.longitude() != 0);
    }

    /* ------------------------------------------------------------------ Lecture */

    @Transactional(readOnly = true)
    public GpsDtos.Overview overview() {
        return new GpsDtos.Overview(!token.isBlank(),
            trackerRepository.findByVehicle_ArchivedAtIsNullOrderByVehicle_Code().stream()
                .map(GpsDtos.Tracker::from).toList(),
            unknown.entrySet().stream()
                .map(e -> new GpsDtos.UnknownDevice(e.getKey(), e.getValue()))
                .sorted(Comparator.comparing(GpsDtos.UnknownDevice::at).reversed()).toList());
    }

    @Transactional(readOnly = true)
    public GpsDtos.Day day(String vehicleId, LocalDate date) {
        vehicle(vehicleId);
        List<GpsDtos.Point> points = positionRepository
            .findByVehicle_IdAndRecordedAtGreaterThanEqualAndRecordedAtLessThanOrderByRecordedAt(vehicleId,
                date.atStartOfDay(ZONE).toInstant(), date.plusDays(1).atStartOfDay(ZONE).toInstant())
            .stream().map(p -> new GpsDtos.Point(p.getRecordedAt(), p.getLatitude(), p.getLongitude(), p.getSpeed()))
            .toList();
        return summarize(points);
    }

    static GpsDtos.Day summarize(List<GpsDtos.Point> points) {
        double meters = 0;
        Duration moving = Duration.ZERO;
        Duration stopped = Duration.ZERO;
        for (int i = 1; i < points.size(); i++) {
            GpsDtos.Point a = points.get(i - 1);
            GpsDtos.Point b = points.get(i);
            Duration time = Duration.between(a.at(), b.at());
            double length = GpsPosition.meters(a.latitude(), a.longitude(), b.latitude(), b.longitude());
            if (length / 1000 / (time.toMillis() / 3_600_000.0) >= MOVING_KMH) {
                meters += length;
                moving = moving.plus(time);
            } else {
                stopped = stopped.plus(time);
            }
        }
        return new GpsDtos.Day(points, Math.round(meters / 100) / 10.0, moving.toMinutes(), stopped.toMinutes());
    }

    /* ----------------------------------------------------------------- Réglages */

    public GpsDtos.Tracker link(String vehicleId, GpsDtos.LinkRequest request, String actorId) {
        Vehicle vehicle = vehicle(vehicleId);
        if (vehicle.isArchived()) {
            throw new BusinessException("VEHICLE_ARCHIVED",
                "L'engin " + vehicle.getCode() + " est retiré du parc.", 409);
        }
        boolean zone = request.zoneRadius() != null;
        if (zone != (request.zoneLatitude() != null) || zone != (request.zoneLongitude() != null)) {
            throw new BusinessException("GPS_ZONE_INCOMPLETE", "Une zone demande un centre et un rayon.", 400);
        }
        String deviceId = request.deviceId().trim();
        trackerRepository.findByDeviceIdIgnoreCase(deviceId)
            .filter(other -> !other.getVehicle().getId().equals(vehicleId))
            .ifPresent(other -> {
                if (!other.getVehicle().isArchived()) {
                    throw new BusinessException("GPS_DEVICE_TAKEN", "Ce boîtier est déjà sur l'engin "
                        + other.getVehicle().getCode() + " : retirez-le d'abord.", 409);
                }
                // L'engin a quitté le parc, son boîtier peut resservir.
                trackerRepository.delete(other);
                trackerRepository.flush();
            });

        GpsTracker tracker = trackerRepository.findByVehicle_Id(vehicleId)
            .orElseGet(() -> GpsTracker.builder().vehicle(vehicle).build());
        tracker.setDeviceId(deviceId);
        tracker.setZoneLatitude(request.zoneLatitude());
        tracker.setZoneLongitude(request.zoneLongitude());
        tracker.setZoneRadius(request.zoneRadius());
        GpsTracker saved = trackerRepository.save(tracker);
        unknown.keySet().removeIf(deviceId::equalsIgnoreCase);
        auditService.log(actorId, AuditEventType.GPS_CHANGED, "Vehicle", vehicleId,
            "Boîtier GPS " + deviceId + " sur l'engin " + vehicle.getCode()
                + (zone ? ", zone de " + request.zoneRadius() + " m" : ", sans zone"));
        return GpsDtos.Tracker.from(saved);
    }

    /** Les trajets déjà relevés restent consultables jusqu'à leur effacement automatique. */
    public void unlink(String vehicleId, String actorId) {
        GpsTracker tracker = trackerRepository.findByVehicle_Id(vehicleId)
            .orElseThrow(() -> new BusinessException("GPS_TRACKER_NOT_FOUND", "Cet engin n'a pas de boîtier.", 404));
        trackerRepository.delete(tracker);
        auditService.log(actorId, AuditEventType.GPS_CHANGED, "Vehicle", vehicleId,
            "Boîtier GPS " + tracker.getDeviceId() + " retiré de l'engin " + tracker.getVehicle().getCode());
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "Africa/Abidjan")
    public void purge() {
        positionRepository.deleteOlderThan(Instant.now().minus(Duration.ofDays(KEEP_DAYS)));
    }

    private Vehicle vehicle(String id) {
        return vehicleRepository.findById(id)
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Engin introuvable.", 404));
    }
}
