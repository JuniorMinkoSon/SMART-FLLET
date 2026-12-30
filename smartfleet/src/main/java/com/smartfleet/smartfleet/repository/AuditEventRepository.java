package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.AuditEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AuditEventRepository extends JpaRepository<AuditEvent, String> {
    List<AuditEvent> findByMissionId(String missionId);
    List<AuditEvent> findByEventTypeIn(List<AuditEventType> types);
    List<AuditEvent> findByActorId(String actorId);
}
