package com.smartfleet.smartfleet.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Session ouverte par une connexion.
 *
 * <p>Les sessions étaient gardées en mémoire : chaque redémarrage de l'API les
 * effaçait, et la formule gratuite de Render l'endort après 15 minutes sans
 * visite. Aucune n'expirait non plus, et désactiver un compte ne fermait pas
 * celles qu'il avait déjà ouvertes.
 *
 * <p>Le jeton lui-même n'est pas conservé : la clé est son empreinte SHA-256.
 * Une copie de la base ne donne donc accès à aucune session.
 */
@Entity
@Table(name = "user_sessions",
    indexes = @Index(name = "idx_user_sessions_user", columnList = "user_id"))
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class UserSession {

    /** Empreinte SHA-256 du jeton, en hexadécimal. */
    @Id
    @Column(name = "token_hash", length = 64)
    private String tokenHash;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false,
        foreignKey = @ForeignKey(name = "fk_user_sessions_user"))
    private User user;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;
}
