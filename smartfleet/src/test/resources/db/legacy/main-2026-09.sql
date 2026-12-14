-- Schéma et données de la version en ligne (branche main, septembre 2026),
-- tels que son API les crée sur PostgreSQL 16 : Hibernate en mode update, puis
-- le jeu d'essai. Obtenu par pg_dump ; mots de passe remplacés.
--
-- Sert à vérifier que les migrations amènent cette base au schéma actuel sans
-- perdre de données (PostgresSchemaMigrationTest).
CREATE TABLE public.audit_events (
    id character varying(255) NOT NULL,
    actor_id character varying(255) NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    details character varying(4000),
    entity_id character varying(255),
    entity_type character varying(255) NOT NULL,
    event_type character varying(50) NOT NULL,
    mission_id character varying(255),
    CONSTRAINT audit_events_event_type_check CHECK (((event_type)::text = ANY ((ARRAY['MISSION_CREATED'::character varying, 'MISSION_ASSIGNED'::character varying, 'MISSION_STARTED'::character varying, 'MISSION_RETURNED'::character varying, 'MISSION_VALIDATED'::character varying, 'MISSION_SENT_TO_MAINTENANCE'::character varying, 'MISSION_CONFLICT_REJECTED'::character varying, 'FUEL_RECORDED'::character varying, 'INSPECTION_RECORDED'::character varying, 'USER_CREATED'::character varying, 'USER_DELETED'::character varying, 'VEHICLE_CREATED'::character varying, 'DRIVER_CREATED'::character varying, 'LOGIN_SUCCESS'::character varying, 'LOGIN_FAILED'::character varying])::text[])))
);
CREATE TABLE public.drivers (
    id character varying(255) NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    email character varying(255) NOT NULL,
    license_expiry_date date,
    license_type character varying(255) NOT NULL,
    matricule character varying(255),
    name character varying(255) NOT NULL,
    phone character varying(255) NOT NULL,
    skills text,
    status character varying(255) NOT NULL,
    updated_at timestamp(6) without time zone,
    vehicle_categories text,
    user_id character varying(255),
    CONSTRAINT drivers_status_check CHECK (((status)::text = ANY ((ARRAY['DISPONIBLE'::character varying, 'RESERVE'::character varying, 'EN_MISSION'::character varying, 'INDISPONIBLE'::character varying])::text[])))
);
CREATE TABLE public.fuel_entries (
    id character varying(255) NOT NULL,
    cost integer NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    quantity double precision NOT NULL,
    receipt_url character varying(255),
    station character varying(255),
    mission_id character varying(255) NOT NULL
);
CREATE TABLE public.inspections (
    id character varying(255) NOT NULL,
    anomaly text,
    bodywork_ok boolean NOT NULL,
    brakes_ok boolean NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    km_reading integer,
    lights_ok boolean NOT NULL,
    inspection_result character varying(20),
    inspection_type character varying(30) NOT NULL,
    tyres_ok boolean NOT NULL,
    inspector_id character varying(255),
    mission_id character varying(255),
    vehicle_id character varying(255) NOT NULL,
    CONSTRAINT inspections_inspection_result_check CHECK (((inspection_result)::text = ANY ((ARRAY['OK'::character varying, 'ATTENTION'::character varying, 'CRITIQUE'::character varying])::text[]))),
    CONSTRAINT inspections_inspection_type_check CHECK (((inspection_type)::text = ANY ((ARRAY['AVANT_DEPART'::character varying, 'APRES_MISSION'::character varying, 'QUOTIDIEN'::character varying, 'PERIODIQUE'::character varying])::text[])))
);
CREATE TABLE public.maintenances (
    id character varying(255) NOT NULL,
    completed_date date,
    cost integer,
    created_at timestamp(6) without time zone NOT NULL,
    description text NOT NULL,
    km_reading integer,
    notes text,
    provider character varying(255),
    scheduled_date date,
    status character varying(20) NOT NULL,
    maintenance_type character varying(30) NOT NULL,
    updated_at timestamp(6) without time zone,
    created_by character varying(255),
    inspection_id character varying(255),
    vehicle_id character varying(255) NOT NULL,
    CONSTRAINT maintenances_maintenance_type_check CHECK (((maintenance_type)::text = ANY ((ARRAY['PREVENTIVE'::character varying, 'CORRECTIVE'::character varying, 'REGLEMENTAIRE'::character varying])::text[]))),
    CONSTRAINT maintenances_status_check CHECK (((status)::text = ANY ((ARRAY['PLANIFIEE'::character varying, 'EN_COURS'::character varying, 'TERMINEE'::character varying, 'ANNULEE'::character varying])::text[])))
);
CREATE TABLE public.missions (
    id character varying(255) NOT NULL,
    arrival_engine_hours integer,
    arrival_fuel integer,
    arrival_km integer,
    budget bigint NOT NULL,
    client character varying(255),
    code character varying(255) NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    departure_engine_hours integer,
    departure_fuel integer,
    departure_km integer,
    end_date timestamp(6) without time zone NOT NULL,
    site character varying(255) NOT NULL,
    start_date timestamp(6) without time zone NOT NULL,
    status character varying(255) NOT NULL,
    updated_at timestamp(6) without time zone,
    driver_id character varying(255) NOT NULL,
    vehicle_id character varying(255) NOT NULL,
    CONSTRAINT missions_status_check CHECK (((status)::text = ANY ((ARRAY['AFFECTEE'::character varying, 'EN_COURS'::character varying, 'CONTROLE'::character varying, 'CLOTUREE'::character varying])::text[])))
);
CREATE TABLE public.users (
    id character varying(255) NOT NULL,
    created_at timestamp(6) without time zone NOT NULL,
    email character varying(255) NOT NULL,
    enabled boolean NOT NULL,
    name character varying(255),
    password character varying(255) NOT NULL,
    role character varying(255) NOT NULL,
    updated_at timestamp(6) without time zone,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['ADMIN'::character varying, 'GESTIONNAIRE'::character varying, 'CONDUCTEUR'::character varying])::text[])))
);
CREATE TABLE public.vehicles (
    id character varying(255) NOT NULL,
    code character varying(255) NOT NULL,
    vehicle_condition character varying(255),
    contract_end_date date,
    created_at timestamp(6) without time zone NOT NULL,
    current_km integer NOT NULL,
    engine_hours integer NOT NULL,
    fuel_level integer NOT NULL,
    initial_km integer NOT NULL,
    license_plate character varying(255) NOT NULL,
    name character varying(255),
    owner_company character varying(255),
    ownership character varying(20),
    site character varying(255),
    status character varying(255) NOT NULL,
    type character varying(255) NOT NULL,
    updated_at timestamp(6) without time zone,
    assigned_driver_id character varying(255),
    CONSTRAINT vehicles_ownership_check CHECK (((ownership)::text = ANY ((ARRAY['INTERNE'::character varying, 'EXTERNE'::character varying])::text[]))),
    CONSTRAINT vehicles_status_check CHECK (((status)::text = ANY ((ARRAY['DISPONIBLE'::character varying, 'RESERVE'::character varying, 'EN_MISSION'::character varying, 'CONTROLE'::character varying, 'MAINTENANCE'::character varying, 'HORS_SERVICE'::character varying])::text[]))),
    CONSTRAINT vehicles_vehicle_condition_check CHECK (((vehicle_condition)::text = ANY ((ARRAY['BON'::character varying, 'MOYEN'::character varying, 'MAUVAIS'::character varying])::text[])))
);
INSERT INTO public.drivers VALUES
	('7a2de4c3-b31e-4635-bc4e-e5cc1cba86aa', '2026-12-11 00:22:24.473982', 'conducteur@smartfleet.com', NULL, 'C', 'MAT-0001', 'Moussa Koné', '+225 07 01 02 03', '["Camion", "Pelle"]', 'DISPONIBLE', '2026-12-11 00:22:24.473982', '["Camion", "Pelle"]', '2db1f050-fff1-40f3-a319-fa56cbcb5a98'),
	('76d63955-8b32-4499-a98d-306a9d79e937', '2026-12-11 00:22:24.60478', 'jean@smartfleet.com', NULL, 'B', 'MAT-0002', 'Jean Kouassi', '+225 07 05 06 07', '["Camion"]', 'DISPONIBLE', '2026-12-11 00:22:24.60478', '["Camion"]', 'b1162e34-62be-4740-aacb-69db887cfc75'),
	('edda107f-d23b-444b-91d5-ee17323f74d7', '2026-12-11 00:22:24.693215', 'awa@smartfleet.com', NULL, 'CE', 'MAT-0003', 'Awa Traoré', '+225 05 11 22 33', '["Pelle", "Tractopelle", "Chargeuse"]', 'DISPONIBLE', '2026-12-11 00:22:24.693215', '["Pelle", "Tractopelle", "Chargeuse"]', '009dc1ca-f59f-421b-9109-b780adb0600e'),
	('02ec1118-4fd2-49f3-a699-ff726f274e95', '2026-12-11 00:22:24.799136', 'bamba@smartfleet.com', NULL, 'CE', 'MAT-0004', 'Bamba Sekou', '+225 01 44 55 66', '["Niveleuse", "Compacteur", "Chargeuse"]', 'DISPONIBLE', '2026-12-11 00:22:24.799136', '["Niveleuse", "Compacteur", "Chargeuse"]', '4a040711-30f8-412d-8c7c-f3c41e30e4c4'),
	('9a6a2bac-c5d2-4ce4-8575-8e736bf71fd4', '2026-12-11 00:22:24.948816', 'fatou@smartfleet.com', NULL, 'C', 'MAT-0005', 'Fatou Diallo', '+225 07 77 88 99', '["Chariot élévateur", "Camion"]', 'DISPONIBLE', '2026-12-11 00:22:24.948816', '["Chariot élévateur", "Camion"]', '576276c5-e4a9-46db-8b39-d2cfb59f63c2');
INSERT INTO public.users VALUES
	('0e04a76f-4d37-41b3-aac2-286c29f6f2a7', '2026-12-11 00:22:24.252199', 'admin@smartfleet.com', true, 'Administrateur', 'hash-de-test', 'ADMIN', '2026-12-11 00:22:24.252199'),
	('5726f088-f6f5-4b5b-a60f-7423b4f3c944', '2026-12-11 00:22:24.381483', 'gestion@smartfleet.com', true, 'Gestionnaire de flotte', 'hash-de-test', 'GESTIONNAIRE', '2026-12-11 00:22:24.381483'),
	('2db1f050-fff1-40f3-a319-fa56cbcb5a98', '2026-12-11 00:22:24.46568', 'conducteur@smartfleet.com', true, 'Moussa Koné', 'hash-de-test', 'CONDUCTEUR', '2026-12-11 00:22:24.46568'),
	('b1162e34-62be-4740-aacb-69db887cfc75', '2026-12-11 00:22:24.597037', 'jean@smartfleet.com', true, 'Jean Kouassi', 'hash-de-test', 'CONDUCTEUR', '2026-12-11 00:22:24.597037'),
	('009dc1ca-f59f-421b-9109-b780adb0600e', '2026-12-11 00:22:24.681275', 'awa@smartfleet.com', true, 'Awa Traoré', 'hash-de-test', 'CONDUCTEUR', '2026-12-11 00:22:24.681275'),
	('4a040711-30f8-412d-8c7c-f3c41e30e4c4', '2026-12-11 00:22:24.781395', 'bamba@smartfleet.com', true, 'Bamba Sekou', 'hash-de-test', 'CONDUCTEUR', '2026-12-11 00:22:24.781395'),
	('576276c5-e4a9-46db-8b39-d2cfb59f63c2', '2026-12-11 00:22:24.926031', 'fatou@smartfleet.com', true, 'Fatou Diallo', 'hash-de-test', 'CONDUCTEUR', '2026-12-11 00:22:24.926031');
INSERT INTO public.vehicles VALUES
	('06edb28f-9dd0-4ced-9757-9d71bd687721', 'ENG-001', 'BON', NULL, '2026-12-11 00:22:24.959014', 52340, 2100, 80, 52340, 'CI-4521-AB', 'Camion benne CAT 797F', NULL, 'INTERNE', 'Abidjan', 'DISPONIBLE', 'Camion', '2026-12-11 00:22:24.959014', NULL),
	('de4abd34-9624-447f-9a30-4b7edfc3f385', 'ENG-002', 'BON', NULL, '2026-12-11 00:22:24.967935', 12480, 1450, 65, 12480, 'CI-8830-CD', 'Pelle hydraulique Sinomach', NULL, 'INTERNE', 'Abidjan', 'DISPONIBLE', 'Pelle', '2026-12-11 00:22:24.967935', NULL),
	('1f5512b3-e938-4eeb-8dca-b46c32f4cd08', 'ENG-003', 'BON', NULL, '2026-12-11 00:22:24.973696', 31200, 1870, 72, 31200, 'CI-2214-EF', 'Tractopelle Komatsu', NULL, 'INTERNE', 'Bouaké', 'DISPONIBLE', 'Tractopelle', '2026-12-11 00:22:24.973696', NULL),
	('73414caa-0f42-4153-961f-68d21753b2e6', 'ENG-004', 'MOYEN', NULL, '2026-12-11 00:22:24.979095', 44100, 2450, 55, 44100, 'CI-6607-GH', 'Chargeuse sur chenilles CAT 973K', NULL, 'INTERNE', 'Bouaké', 'DISPONIBLE', 'Chargeuse', '2026-12-11 00:22:24.979095', NULL),
	('2488916d-f31c-4479-bf1b-f610c0fa4486', 'ENG-005', 'BON', NULL, '2026-12-11 00:22:24.985043', 18760, 990, 88, 18760, 'CI-1198-IJ', 'Chargeuse sur pneus CAT', NULL, 'INTERNE', 'San Pedro', 'DISPONIBLE', 'Chargeuse', '2026-12-11 00:22:24.985043', NULL),
	('23f89992-dcb8-4f46-97ec-e7f86f4ea614', 'ENG-006', 'BON', NULL, '2026-12-11 00:22:24.990994', 26400, 1320, 60, 26400, 'CI-7743-KL', 'Niveleuse John Deere', NULL, 'INTERNE', 'San Pedro', 'DISPONIBLE', 'Niveleuse', '2026-12-11 00:22:24.990994', NULL),
	('5ad968a6-8fc5-4f34-a944-4c0399c2885a', 'ENG-007', 'BON', NULL, '2026-12-11 00:22:24.996423', 9800, 640, 75, 9800, 'CI-3352-MN', 'Compacteur Bomag', 'Loca-Engins CI', 'EXTERNE', 'Abidjan', 'DISPONIBLE', 'Compacteur', '2026-12-11 00:22:24.996952', NULL),
	('4489fadb-2726-48c4-81d4-1826aeeec16d', 'ENG-008', 'MOYEN', NULL, '2026-12-11 00:22:25.002561', 5400, 410, 18, 5400, 'CI-9021-OP', 'Chariot élévateur JAC', 'Loca-Engins CI', 'EXTERNE', 'Abidjan', 'DISPONIBLE', 'Chariot élévateur', '2026-12-11 00:22:25.002561', NULL);
ALTER TABLE ONLY public.audit_events
    ADD CONSTRAINT audit_events_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT drivers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.fuel_entries
    ADD CONSTRAINT fuel_entries_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.inspections
    ADD CONSTRAINT inspections_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.maintenances
    ADD CONSTRAINT maintenances_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.missions
    ADD CONSTRAINT missions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT uk32lhw9hagdw3gimb6mji34knh UNIQUE (matricule);
ALTER TABLE ONLY public.missions
    ADD CONSTRAINT uk5x7d0wd7w5n9dwqw6yjpxyy3e UNIQUE (code);
ALTER TABLE ONLY public.users
    ADD CONSTRAINT uk6dotkott2kjsp8vw4d0m25fb7 UNIQUE (email);
ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT uk86ydbxy4idxhnwo2mu9r9sj0a UNIQUE (code);
ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT uk9vovnbiegxevdhqfcwvp2g8pj UNIQUE (license_plate);
ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT ukojm6yjeacqc5cthc73k5twsnj UNIQUE (user_id);
ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT ukre66mdta4hy6pxm2w1rqu08jv UNIQUE (email);
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT vehicles_pkey PRIMARY KEY (id);
CREATE INDEX idx_inspections_mission ON public.inspections USING btree (mission_id);
CREATE INDEX idx_inspections_vehicle ON public.inspections USING btree (vehicle_id);
CREATE INDEX idx_maintenances_status ON public.maintenances USING btree (status);
CREATE INDEX idx_maintenances_vehicle ON public.maintenances USING btree (vehicle_id);
ALTER TABLE ONLY public.inspections
    ADD CONSTRAINT fk4l1xrpf4js7gv1jb2v31djrw0 FOREIGN KEY (mission_id) REFERENCES public.missions(id);
ALTER TABLE ONLY public.drivers
    ADD CONSTRAINT fkfscpnjt46gco44xh86l99rxh7 FOREIGN KEY (user_id) REFERENCES public.users(id);
ALTER TABLE ONLY public.fuel_entries
    ADD CONSTRAINT fkgc4gkgo9yfyyeif1cooerygh FOREIGN KEY (mission_id) REFERENCES public.missions(id);
ALTER TABLE ONLY public.maintenances
    ADD CONSTRAINT fkig213wnbwpn4bj6uih1htirv1 FOREIGN KEY (created_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.inspections
    ADD CONSTRAINT fklfc8sgfw636xmcre6gj9ra4pe FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);
ALTER TABLE ONLY public.vehicles
    ADD CONSTRAINT fkn3kqm0follq3x0r6duq0105yx FOREIGN KEY (assigned_driver_id) REFERENCES public.drivers(id);
ALTER TABLE ONLY public.missions
    ADD CONSTRAINT fkp3bb6bwy4w63rlukfpmo0rfl3 FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);
ALTER TABLE ONLY public.inspections
    ADD CONSTRAINT fkqkqo95y0pminpdauc8c5h0qmf FOREIGN KEY (inspector_id) REFERENCES public.users(id);
ALTER TABLE ONLY public.maintenances
    ADD CONSTRAINT fkqut5d8py43kadv9flmhfsuy36 FOREIGN KEY (inspection_id) REFERENCES public.inspections(id);
ALTER TABLE ONLY public.missions
    ADD CONSTRAINT fksv31toxihujddd84y3imrwpb9 FOREIGN KEY (driver_id) REFERENCES public.drivers(id);
ALTER TABLE ONLY public.maintenances
    ADD CONSTRAINT fktco4p0hdx2v19ou9740t2wy3u FOREIGN KEY (vehicle_id) REFERENCES public.vehicles(id);

-- Activité ajoutée à la main : une mission clôturée avec son plein, ses deux
-- contrôles, une intervention et le journal correspondant.
INSERT INTO public.missions (id, arrival_engine_hours, arrival_fuel, arrival_km, budget, client, code, created_at, departure_engine_hours, departure_fuel, departure_km, end_date, site, start_date, status, updated_at, driver_id, vehicle_id) VALUES
('a1000000-0000-0000-0000-000000000001', 4827, 31, 128587, 1500000, 'Génie Sélect', 'MS-0001', '2026-09-10 08:00:00', 4820, 82, 128450, '2026-09-12 17:00:00', 'Chantier Alpha', '2026-09-10 08:00:00', 'CLOTUREE', '2026-09-12 18:00:00', 'edda107f-d23b-444b-91d5-ee17323f74d7', '06edb28f-9dd0-4ced-9757-9d71bd687721');
INSERT INTO public.fuel_entries (id, cost, created_at, quantity, receipt_url, station, mission_id) VALUES
('a2000000-0000-0000-0000-000000000001', 45000, '2026-09-11 10:00:00', 60.5, NULL, 'Station Yopougon', 'a1000000-0000-0000-0000-000000000001');
INSERT INTO public.inspections (id, anomaly, bodywork_ok, brakes_ok, created_at, km_reading, lights_ok, inspection_result, inspection_type, tyres_ok, inspector_id, mission_id, vehicle_id) VALUES
('a3000000-0000-0000-0000-000000000001', NULL, true, true, '2026-09-10 07:50:00', 128450, true, 'OK', 'AVANT_DEPART', true, '009dc1ca-f59f-421b-9109-b780adb0600e', 'a1000000-0000-0000-0000-000000000001', '06edb28f-9dd0-4ced-9757-9d71bd687721'),
('a3000000-0000-0000-0000-000000000002', 'Pneu avant usé', true, true, '2026-09-12 17:10:00', 128587, true, 'ATTENTION', 'APRES_MISSION', false, '009dc1ca-f59f-421b-9109-b780adb0600e', 'a1000000-0000-0000-0000-000000000001', '06edb28f-9dd0-4ced-9757-9d71bd687721');
INSERT INTO public.maintenances (id, completed_date, cost, created_at, description, km_reading, notes, provider, scheduled_date, status, maintenance_type, updated_at, created_by, inspection_id, vehicle_id) VALUES
('a4000000-0000-0000-0000-000000000001', '2026-09-15', 85000, '2026-09-13 09:00:00', 'Remplacement du pneu avant', 128587, NULL, 'Garage du Plateau', '2026-09-14', 'TERMINEE', 'CORRECTIVE', '2026-09-15 16:00:00', '5726f088-f6f5-4b5b-a60f-7423b4f3c944', 'a3000000-0000-0000-0000-000000000002', '06edb28f-9dd0-4ced-9757-9d71bd687721');
INSERT INTO public.audit_events (id, actor_id, created_at, details, entity_id, entity_type, event_type, mission_id) VALUES
('a5000000-0000-0000-0000-000000000001', '5726f088-f6f5-4b5b-a60f-7423b4f3c944', '2026-09-09 15:00:00', NULL, 'a1000000-0000-0000-0000-000000000001', 'MISSION', 'MISSION_CREATED', 'a1000000-0000-0000-0000-000000000001'),
('a5000000-0000-0000-0000-000000000002', '5726f088-f6f5-4b5b-a60f-7423b4f3c944', '2026-09-12 18:00:00', NULL, 'a1000000-0000-0000-0000-000000000001', 'MISSION', 'MISSION_VALIDATED', 'a1000000-0000-0000-0000-000000000001');
