package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Optional;

public interface UserSessionRepository extends JpaRepository<UserSession, String> {

    /** Session encore valide, avec son compte, en une seule requête. */
    @Query("select s from UserSession s join fetch s.user "
        + "where s.tokenHash = :hash and s.expiresAt > :now")
    Optional<UserSession> findValid(@Param("hash") String hash, @Param("now") LocalDateTime now);

    @Modifying
    @Query("delete from UserSession s where s.user.id = :userId")
    int deleteAllOf(@Param("userId") String userId);

    @Modifying
    @Query("delete from UserSession s where s.user.id = :userId and s.tokenHash <> :keep")
    int deleteAllOfExcept(@Param("userId") String userId, @Param("keep") String keepHash);

    @Modifying
    @Query("delete from UserSession s where s.expiresAt <= :now")
    int deleteExpired(@Param("now") LocalDateTime now);
}
