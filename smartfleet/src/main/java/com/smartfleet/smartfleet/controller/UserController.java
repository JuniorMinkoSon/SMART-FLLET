package com.smartfleet.smartfleet.controller;

import com.smartfleet.smartfleet.dto.CreateUserRequest;
import com.smartfleet.smartfleet.config.DemoAccounts;
import com.smartfleet.smartfleet.dto.AccountDtos;
import com.smartfleet.smartfleet.dto.UserResponse;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.User;
import com.smartfleet.smartfleet.security.SecurityUtil;
import com.smartfleet.smartfleet.service.AuditService;
import com.smartfleet.smartfleet.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final AuditService auditService;
    private final SecurityUtil securityUtil;
    private final DemoAccounts demoAccounts;

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> createUser(@Valid @RequestBody CreateUserRequest request) {
        User user = userService.createUser(request.getEmail(), request.getPassword(),
            request.getName(), request.getRole());
        auditService.log(securityUtil.getCurrentUserId(), AuditEventType.USER_CREATED,
            "User", user.getId(), "Compte " + user.getEmail() + " cree (" + user.getRole() + ")");
        return new ResponseEntity<>(UserResponse.from(user), HttpStatus.CREATED);
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<UserResponse>> getAllUsers() {
        return ResponseEntity.ok(userService.getAllUsers().stream()
            .map(this::view).toList());
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'GESTIONNAIRE')")
    public ResponseEntity<UserResponse> getUser(@PathVariable String id) {
        return userService.getUserById(id)
            .map(this::view)
            .map(ResponseEntity::ok)
            .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteUser(@PathVariable String id) {
        userService.deleteUser(securityUtil.getCurrentUserId(), id);
        auditService.log(securityUtil.getCurrentUserId(), AuditEventType.USER_DELETED,
            "User", id, "Compte supprime");
        return ResponseEntity.noContent().build();
    }

    /** Désactive ou réactive un compte ; désactivé, il perd ses sessions. */
    @PutMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> setStatus(@PathVariable String id,
                                                  @Valid @RequestBody AccountDtos.StatusRequest request) {
        User user = userService.setEnabled(securityUtil.getCurrentUserId(), id, request.getEnabled());
        auditService.log(securityUtil.getCurrentUserId(),
            user.getEnabled() ? AuditEventType.USER_ENABLED : AuditEventType.USER_DISABLED,
            "User", id, "Compte " + user.getEmail() + (user.getEnabled() ? " réactivé" : " désactivé"));
        return ResponseEntity.ok(view(user));
    }

    /** Fixe un nouveau mot de passe, à communiquer à la personne. */
    @PutMapping("/{id}/password")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> resetPassword(@PathVariable String id,
                                                      @Valid @RequestBody AccountDtos.ResetPasswordRequest request) {
        User user = userService.resetPassword(securityUtil.getCurrentUserId(), id, request.getPassword());
        auditService.log(securityUtil.getCurrentUserId(), AuditEventType.PASSWORD_RESET,
            "User", id, "Mot de passe de " + user.getEmail() + " réinitialisé");
        return ResponseEntity.ok(view(user));
    }

    private UserResponse view(User user) {
        return UserResponse.from(user, demoAccounts.hasPublicPassword(user));
    }
}
