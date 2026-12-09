-- =============================================================
--  GestUsine - Schéma de la base de données (SQLite)
--  Projet Atelier Génie Logiciel - TWIN 2 - ESATIC 2026/2027
--  Obtenu à partir du MLD (passage MCD -> MLD -> MPD)
-- =============================================================

PRAGMA foreign_keys = ON;

-- ---------- Organisation ----------

CREATE TABLE IF NOT EXISTS equipe (
    num_equipe              INTEGER PRIMARY KEY AUTOINCREMENT,
    libelle                 TEXT    NOT NULL,
    matricule_responsable   TEXT    REFERENCES operateur(matricule) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS operateur (
    matricule       TEXT    PRIMARY KEY,
    nom             TEXT    NOT NULL,
    prenom          TEXT    NOT NULL,
    date_entree     TEXT    NOT NULL,
    num_equipe      INTEGER NOT NULL REFERENCES equipe(num_equipe)
);

CREATE TABLE IF NOT EXISTS atelier (
    num_atelier             INTEGER PRIMARY KEY AUTOINCREMENT,
    libelle                 TEXT    NOT NULL,
    -- un atelier a un seul responsable, un opérateur ne dirige qu'un atelier
    matricule_responsable   TEXT    UNIQUE REFERENCES operateur(matricule) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS ligne_fabrication (
    num_ligne                   INTEGER PRIMARY KEY AUTOINCREMENT,
    libelle                     TEXT    NOT NULL,
    nb_operateurs_necessaires   INTEGER NOT NULL CHECK (nb_operateurs_necessaires > 0),
    num_atelier                 INTEGER NOT NULL REFERENCES atelier(num_atelier)
);

CREATE TABLE IF NOT EXISTS machine (
    num_machine         INTEGER PRIMARY KEY AUTOINCREMENT,
    code                TEXT    NOT NULL UNIQUE,
    designation         TEXT    NOT NULL,
    marque              TEXT,
    date_mise_service   TEXT,
    etat                TEXT    NOT NULL DEFAULT 'EN_SERVICE'
                        CHECK (etat IN ('EN_SERVICE','EN_PANNE','EN_MAINTENANCE','HORS_SERVICE')),
    num_ligne           INTEGER NOT NULL REFERENCES ligne_fabrication(num_ligne)
);

-- ---------- Production ----------

CREATE TABLE IF NOT EXISTS produit (
    reference               TEXT    PRIMARY KEY,
    designation             TEXT    NOT NULL,
    prix_vente_unitaire     REAL    NOT NULL CHECK (prix_vente_unitaire >= 0),
    quantite_stock          INTEGER NOT NULL DEFAULT 0 CHECK (quantite_stock >= 0)
);

CREATE TABLE IF NOT EXISTS lot_production (
    num_lot             TEXT    PRIMARY KEY,
    date_production     TEXT    NOT NULL,
    quantite_produite   INTEGER NOT NULL DEFAULT 0 CHECK (quantite_produite >= 0),
    observation         TEXT,
    num_ligne           INTEGER NOT NULL REFERENCES ligne_fabrication(num_ligne),
    reference_produit   TEXT    NOT NULL REFERENCES produit(reference)
);

-- association "Travailler" : un lot est réalisé par un ou plusieurs ouvriers
CREATE TABLE IF NOT EXISTS participation_lot (
    num_lot     TEXT NOT NULL REFERENCES lot_production(num_lot) ON DELETE CASCADE,
    matricule   TEXT NOT NULL REFERENCES operateur(matricule),
    PRIMARY KEY (num_lot, matricule)
);

CREATE TABLE IF NOT EXISTS type_incident (
    code_type   TEXT PRIMARY KEY,
    libelle     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incident (
    num_incident    INTEGER PRIMARY KEY AUTOINCREMENT,
    date_incident   TEXT    NOT NULL,
    temps_arret     INTEGER NOT NULL CHECK (temps_arret >= 0),   -- en minutes
    description     TEXT,
    num_lot         TEXT    NOT NULL REFERENCES lot_production(num_lot) ON DELETE CASCADE,
    code_type       TEXT    NOT NULL REFERENCES type_incident(code_type)
);

-- ---------- Maintenance & stock ----------

CREATE TABLE IF NOT EXISTS piece (
    reference           TEXT    PRIMARY KEY,
    libelle             TEXT    NOT NULL,
    prix_unitaire_ht    REAL    NOT NULL DEFAULT 0 CHECK (prix_unitaire_ht >= 0),
    quantite_stock      INTEGER NOT NULL DEFAULT 0 CHECK (quantite_stock >= 0),
    seuil_alerte        INTEGER NOT NULL DEFAULT 5 CHECK (seuil_alerte >= 0)
);

-- nomenclature : une pièce entre (en n exemplaires) dans la composition d'une autre
CREATE TABLE IF NOT EXISTS nomenclature (
    ref_composee    TEXT    NOT NULL REFERENCES piece(reference) ON DELETE CASCADE,
    ref_composant   TEXT    NOT NULL REFERENCES piece(reference) ON DELETE CASCADE,
    quantite        INTEGER NOT NULL CHECK (quantite > 0),
    PRIMARY KEY (ref_composee, ref_composant),
    CHECK (ref_composee <> ref_composant)
);

CREATE TABLE IF NOT EXISTS fournisseur (
    code_fournisseur    TEXT PRIMARY KEY,
    raison_sociale      TEXT NOT NULL,
    adresse             TEXT,
    telephone           TEXT
);

-- association "Fournir" : fournisseurs habituels d'une pièce
CREATE TABLE IF NOT EXISTS piece_fournisseur (
    ref_piece           TEXT NOT NULL REFERENCES piece(reference) ON DELETE CASCADE,
    code_fournisseur    TEXT NOT NULL REFERENCES fournisseur(code_fournisseur) ON DELETE CASCADE,
    PRIMARY KEY (ref_piece, code_fournisseur)
);

-- historique des prix et dates d'achat
CREATE TABLE IF NOT EXISTS achat (
    num_achat           INTEGER PRIMARY KEY AUTOINCREMENT,
    date_achat          TEXT    NOT NULL,
    prix_achat          REAL    NOT NULL CHECK (prix_achat >= 0),
    quantite            INTEGER NOT NULL CHECK (quantite > 0),
    ref_piece           TEXT    NOT NULL REFERENCES piece(reference),
    code_fournisseur    TEXT    NOT NULL REFERENCES fournisseur(code_fournisseur)
);

CREATE TABLE IF NOT EXISTS intervention (
    num_intervention    INTEGER PRIMARY KEY AUTOINCREMENT,
    date_heure_debut    TEXT    NOT NULL,
    duree               INTEGER NOT NULL DEFAULT 0 CHECK (duree >= 0),     -- en minutes
    type_maintenance    TEXT    NOT NULL DEFAULT 'CORRECTIVE'
                        CHECK (type_maintenance IN ('PREVENTIVE','CORRECTIVE')),
    statut              TEXT    NOT NULL DEFAULT 'TERMINEE'
                        CHECK (statut IN ('PLANIFIEE','EN_COURS','TERMINEE')),
    description         TEXT,
    num_machine         INTEGER NOT NULL REFERENCES machine(num_machine)
);

-- association "Effectuer" : une maintenance est faite par un ou plusieurs opérateurs
CREATE TABLE IF NOT EXISTS intervention_operateur (
    num_intervention    INTEGER NOT NULL REFERENCES intervention(num_intervention) ON DELETE CASCADE,
    matricule           TEXT    NOT NULL REFERENCES operateur(matricule),
    PRIMARY KEY (num_intervention, matricule)
);

-- association "Consommer" : pièces utilisées pendant l'intervention
CREATE TABLE IF NOT EXISTS consommation (
    num_intervention    INTEGER NOT NULL REFERENCES intervention(num_intervention) ON DELETE CASCADE,
    ref_piece           TEXT    NOT NULL REFERENCES piece(reference),
    quantite            INTEGER NOT NULL CHECK (quantite > 0),
    PRIMARY KEY (num_intervention, ref_piece)
);

-- ---------- Sécurité ----------

CREATE TABLE IF NOT EXISTS utilisateur (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    login           TEXT    NOT NULL UNIQUE,
    mot_de_passe    TEXT    NOT NULL,
    nom_complet     TEXT    NOT NULL,
    role            TEXT    NOT NULL
                    CHECK (role IN ('ADMIN','RESP_PROD','RESP_MAINT','OPERATEUR','MAGASINIER')),
    matricule       TEXT    REFERENCES operateur(matricule) ON DELETE SET NULL,
    actif           INTEGER NOT NULL DEFAULT 1,
    derniere_connexion TEXT
);

CREATE INDEX IF NOT EXISTS idx_lot_date      ON lot_production(date_production);
CREATE INDEX IF NOT EXISTS idx_incident_lot  ON incident(num_lot);
CREATE INDEX IF NOT EXISTS idx_interv_mach   ON intervention(num_machine);
CREATE INDEX IF NOT EXISTS idx_achat_piece   ON achat(ref_piece);
