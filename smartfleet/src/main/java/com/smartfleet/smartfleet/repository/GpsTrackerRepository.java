package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.GpsTracker;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface GpsTrackerRepository extends JpaRepository<GpsTracker, String> {

    Optional<GpsTracker> findByVehicle_Id(String vehicleId);

    Optional<GpsTracker> findByDeviceIdIgnoreCase(String deviceId);

    List<GpsTracker> findByVehicle_ArchivedAtIsNullOrderByVehicle_Code();

    /** Un point arrivé en retard complète le trajet sans faire reculer l'engin sur la carte. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
        update GpsTracker t set t.lastLatitude = :latitude, t.lastLongitude = :longitude,
            t.lastSpeed = :speed, t.lastAt = :at
        where t.id = :id and (t.lastAt is null or t.lastAt < :at)""")
    void moveTo(String id, double latitude, double longitude, double speed, Instant at);
}
