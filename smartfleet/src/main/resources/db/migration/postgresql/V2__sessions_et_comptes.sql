-- SmartFleet : sessions de connexion en base et journal des comptes (version 2).
--
-- Les sessions étaient tenues en mémoire : elles disparaissaient à chaque
-- redémarrage de l'API (et Render l'endort après 15 minutes sans visite),
-- n'expiraient jamais et survivaient à la désactivation du compte. Elles sont
-- désormais en base, avec une date d'expiration. Seule l'empreinte SHA-256 du
-- jeton est conservée.
--
-- Le journal reçoit quatre nouveaux événements : compte désactivé, compte
-- réactivé, mot de passe changé par son titulaire, mot de passe réinitialisé
-- par l'administrateur.
--
-- Rejouable comme V1 : une base dont Hibernate aurait déjà créé la table
-- (développement, ancien réglage) arrive au même état.

create table if not exists user_sessions (
    created_at timestamp(6) not null,
    expires_at timestamp(6) not null,
    token_hash varchar(64) not null,
    user_id varchar(255) not null,
    constraint user_sessions_pkey primary key (token_hash),
    constraint fk_user_sessions_user foreign key (user_id) references users (id)
);

create index if not exists idx_user_sessions_user on user_sessions (user_id);

alter table audit_events drop constraint if exists audit_events_event_type_check;
alter table audit_events add constraint audit_events_event_type_check check (event_type in (
    'MISSION_CREATED', 'MISSION_ASSIGNED', 'MISSION_STARTED', 'MISSION_RETURNED',
    'MISSION_VALIDATED', 'MISSION_SENT_TO_MAINTENANCE', 'MISSION_CONFLICT_REJECTED',
    'FUEL_RECORDED', 'EXPENSE_RECORDED', 'EXPENSE_DELETED', 'INSPECTION_RECORDED',
    'USER_CREATED', 'USER_DELETED', 'USER_DISABLED', 'USER_ENABLED',
    'PASSWORD_CHANGED', 'PASSWORD_RESET', 'VEHICLE_CREATED', 'VEHICLE_UPDATED',
    'VEHICLE_ARCHIVED', 'VEHICLE_RESTORED', 'VEHICLE_DELETED', 'DRIVER_CREATED',
    'LOGIN_SUCCESS', 'LOGIN_FAILED'));
