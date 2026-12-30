package com.smartfleet.smartfleet.repository;

import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.entity.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, String> {
    Optional<User> findByEmail(String email);

    /** Pour refuser « A@x.ci » quand « a@x.ci » existe déjà. */
    boolean existsByEmailIgnoreCase(String email);

    boolean existsByRoleAndEnabledTrue(UserRole role);

    long countByRoleAndEnabledTrue(UserRole role);
}
