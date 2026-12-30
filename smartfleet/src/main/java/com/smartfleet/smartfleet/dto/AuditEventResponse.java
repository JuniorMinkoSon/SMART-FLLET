package com.smartfleet.smartfleet.dto;

import com.smartfleet.smartfleet.entity.AuditEvent;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Evenement du journal, tel que les ecrans le consomment.
 *
 * L'entite n'est pas renvoyee directement : elle porte l'identifiant technique
 * de l'auteur, qui n'a pas de sens dans une interface. Le libelle lisible est
 * calcule ici, une seule fois, plutot que reecrit par chaque ecran.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditEventResponse {

    private String id;
    private String eventType;
    /** Phrase prete a afficher, deja en francais. */
    private String label;
    private String entityType;
    private String entityId;
    private String missionId;
    private String details;
    private LocalDateTime createdAt;

    public static AuditEventResponse from(AuditEvent e) {
        return AuditEventResponse.builder()
            .id(e.getId())
            .eventType(e.getEventType().name())
            .label(labelFor(e))
            .entityType(e.getEntityType())
            .entityId(e.getEntityId())
            .missionId(e.getMissionId())
            .details(e.getDetails())
            .createdAt(e.getCreatedAt())
            .build();
    }

    /**
     * Libelle metier de l'evenement.
     *
     * Formule du point de vue de celui qui a agi : l'historique d'un conducteur
     * lui rappelle ce qu'il a fait, pas ce que le systeme a enregistre.
     */
    private static String labelFor(AuditEvent e) {
        return switch (e.getEventType()) {
            case MISSION_CREATED -> "Mission creee";
            case MISSION_ASSIGNED -> "Mission affectee";
            case MISSION_CANCELLED -> "Mission annulee";
            case MISSION_STARTED -> "Depart de mission";
            case MISSION_RETURNED -> "Retour de mission";
            case MISSION_VALIDATED -> "Retour valide";
            case MISSION_SENT_TO_MAINTENANCE -> "Engin envoye en atelier";
            case MISSION_CONFLICT_REJECTED -> "Affectation refusee";
            case FUEL_RECORDED -> "Ravitaillement";
            case FUEL_DELETED -> "Ravitaillement supprime";
            case EXPENSE_RECORDED -> "Depense saisie";
            case EXPENSE_DELETED -> "Depense supprimee";
            case INSPECTION_RECORDED -> "Controle effectue";
            case INCIDENT_REPORTED -> "Incident signale";
            case INCIDENT_SENT_TO_WORKSHOP -> "Incident envoye a l'atelier";
            case INCIDENT_RESOLVED -> "Incident regle";
            case MAINTENANCE_PLAN_ADDED -> "Entretien programme";
            case MAINTENANCE_PLAN_DELETED -> "Entretien programme supprime";
            case DOCUMENT_ADDED -> "Document ajoute";
            case DOCUMENT_DELETED -> "Document supprime";
            case USER_CREATED -> "Compte cree";
            case USER_DELETED -> "Compte supprime";
            case USER_DISABLED -> "Compte desactive";
            case USER_ENABLED -> "Compte reactive";
            case PASSWORD_CHANGED -> "Mot de passe change";
            case PASSWORD_RESET -> "Mot de passe reinitialise";
            case VEHICLE_CREATED -> "Engin ajoute";
            case VEHICLE_UPDATED -> "Fiche engin modifiee";
            case VEHICLE_ARCHIVED -> "Engin retire du parc";
            case VEHICLE_RESTORED -> "Engin remis au parc";
            case VEHICLE_DELETED -> "Engin supprime";
            case GPS_CHANGED -> "Suivi GPS modifie";
            case REPORT_SCHEDULE_CHANGED -> "Envoi des rapports modifie";
            case DRIVER_CREATED -> "Conducteur ajoute";
            case LOGIN_SUCCESS -> "Connexion";
            case LOGIN_FAILED -> "Echec de connexion";
        };
    }
}
