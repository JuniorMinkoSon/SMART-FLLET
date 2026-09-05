package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.UserRole;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Identite renvoyee a la connexion.
 *
 * Porte l'identifiant de la fiche conducteur ({@code driverId}) en plus de
 * celui du compte : ce sont deux choses distinctes. Le compte sert a
 * s'authentifier, la fiche porte les habilitations et recoit les missions.
 * Sans ce lien, l'interface d'un conducteur ne peut rattacher la personne
 * connectee a aucune mission — elle connait un utilisateur, pas un conducteur.
 *
 * Le champ est nul pour un administrateur ou un gestionnaire, qui n'ont pas de
 * fiche conducteur.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    private String id;
    private String email;
    private String name;
    private UserRole role;
    private String token;

    /** Fiche conducteur rattachee au compte, si elle existe. */
    private String driverId;
}
