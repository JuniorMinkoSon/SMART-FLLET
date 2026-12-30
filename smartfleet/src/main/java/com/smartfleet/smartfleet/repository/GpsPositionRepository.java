package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.GpsPosition;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;

public interface GpsPositionRepository extends JpaRepository<GpsPosition, String> {

    boolean existsByVehicle_IdAndRecordedAt(String vehicleId, Instant recordedAt);

    List<GpsPosition> findByVehicle_IdAndRecordedAtGreaterThanEqualAndRecordedAtLessThanOrderByRecordedAt(
        String vehicleId, Instant from, Instant to);

    @Modifying
    @Query("delete from GpsPosition p where p.recordedAt < :limit")
    int deleteOlderThan(Instant limit);

    @Modifying
    @Query("delete from GpsPosition p where p.vehicle.id = :vehicleId")
    void deleteByVehicle(String vehicleId);
}
