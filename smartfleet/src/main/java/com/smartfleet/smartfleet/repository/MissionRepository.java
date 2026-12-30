package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.Mission;
import com.smartfleet.smartfleet.entity.MissionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface MissionRepository extends JpaRepository<Mission, String> {

    List<Mission> findByDriver_Id(String driverId);

    List<Mission> findByStatus(MissionStatus status);

    /** Nombre de missions d'un engin, clôturées comprises. */
    long countByVehicle_Id(String vehicleId);

    /**
     * Vrai si l'engin porte une mission encore ouverte (ni clôturée, ni annulée).
     *
     * Une telle mission engage l'engin (réservé, sur le terrain ou en attente de
     * contrôle) : on ne peut ni le retirer du parc ni changer son type.
     */
    boolean existsByVehicle_IdAndStatusNotIn(String vehicleId, Collection<MissionStatus> statuses);

    /** Missions d'un engin dans l'un des états donnés, hors la mission indiquée. */
    List<Mission> findByVehicle_IdAndStatusInAndIdNot(String vehicleId, Collection<MissionStatus> statuses,
                                                      String excludedId);

    /** Missions d'un opérateur dans l'un des états donnés, hors la mission indiquée. */
    List<Mission> findByDriver_IdAndStatusInAndIdNot(String driverId, Collection<MissionStatus> statuses,
                                                     String excludedId);

    /** Vrai si l'engin a encore une réservation à venir (mission affectée, pas encore partie). */
    boolean existsByVehicle_IdAndStatus(String vehicleId, MissionStatus status);

    /** Même question, sans compter la mission indiquée (celle qu'on annule ou qui change d'engin). */
    boolean existsByVehicle_IdAndStatusAndIdNot(String vehicleId, MissionStatus status, String excludedId);

    /**
     * ANTI-OVERBOOKING — missions d'un engin qui chevauchent la période [start, end].
     * Deux périodes se chevauchent si  start <= autreFin  ET  end >= autreDébut.
     * Les missions clôturées et la mission éventuellement en cours de modification
     * ({@code excludedId}) sont ignorées.
     */
    @Query("""
        SELECT m FROM Mission m
        WHERE m.vehicle.id = :vehicleId
          AND m.status NOT IN (com.smartfleet.smartfleet.entity.MissionStatus.CLOTUREE,
                               com.smartfleet.smartfleet.entity.MissionStatus.ANNULEE)
          AND (:excludedId IS NULL OR m.id <> :excludedId)
          AND m.startDate <= :end
          AND m.endDate >= :start
        """)
    List<Mission> findVehicleOverlaps(@Param("vehicleId") String vehicleId,
                                      @Param("start") LocalDateTime start,
                                      @Param("end") LocalDateTime end,
                                      @Param("excludedId") String excludedId);

    /**
     * ANTI-OVERBOOKING — même règle pour l'opérateur, à une différence près :
     * une mission rentrée (en contrôle) ne l'occupe plus. Il a rendu l'engin ;
     * seul l'engin attend la validation du chef de projet.
     */
    @Query("""
        SELECT m FROM Mission m
        WHERE m.driver.id = :driverId
          AND m.status NOT IN (com.smartfleet.smartfleet.entity.MissionStatus.CLOTUREE,
                               com.smartfleet.smartfleet.entity.MissionStatus.ANNULEE)
          AND m.status <> com.smartfleet.smartfleet.entity.MissionStatus.CONTROLE
          AND (:excludedId IS NULL OR m.id <> :excludedId)
          AND m.startDate <= :end
          AND m.endDate >= :start
        """)
    List<Mission> findDriverOverlaps(@Param("driverId") String driverId,
                                     @Param("start") LocalDateTime start,
                                     @Param("end") LocalDateTime end,
                                     @Param("excludedId") String excludedId);

    /** Missions non clôturées qui chevauchent la période : disponibilités de l'assistant et du planning. */
    @Query("""
        SELECT m FROM Mission m
        WHERE m.status NOT IN (com.smartfleet.smartfleet.entity.MissionStatus.CLOTUREE,
                               com.smartfleet.smartfleet.entity.MissionStatus.ANNULEE)
          AND m.startDate <= :end
          AND m.endDate >= :start
        """)
    List<Mission> findOverlapping(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    /** Ids des engins occupés sur la période — sert aux suggestions d'alternatives. */
    @Query("""
        SELECT DISTINCT m.vehicle.id FROM Mission m
        WHERE m.status NOT IN (com.smartfleet.smartfleet.entity.MissionStatus.CLOTUREE,
                               com.smartfleet.smartfleet.entity.MissionStatus.ANNULEE)
          AND m.startDate <= :end
          AND m.endDate >= :start
        """)
    List<String> findBusyVehicleIds(@Param("start") LocalDateTime start,
                                    @Param("end") LocalDateTime end);
}
