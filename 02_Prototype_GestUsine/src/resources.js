'use strict';

/**
 * Définition déclarative des ressources gérées par l'application.
 * Inspiré du principe des "modèles" d'Odoo : à partir de cette description,
 * le moteur CRUD (core/crud.js) génère l'API REST et l'interface construit
 * automatiquement les listes et les formulaires.
 *
 * Convention : pour un champ de type "ref", la requête de liste renvoie
 * une colonne <champ>__label utilisée pour l'affichage.
 */

const { ROLES } = require('./core/auth');
const production = require('./services/productionService');
const maintenance = require('./services/maintenanceService');
const stock = require('./services/stockService');
const securite = require('./services/securiteService');

const opt = (obj) => Object.entries(obj).map(([value, label]) => ({ value, label }));

const ETATS_MACHINE = {
  EN_SERVICE: 'En service',
  EN_PANNE: 'En panne',
  EN_MAINTENANCE: 'En maintenance',
  HORS_SERVICE: 'Hors service',
};
const TYPES_MAINT = { PREVENTIVE: 'Préventive', CORRECTIVE: 'Corrective' };
const STATUTS_INTERV = { PLANIFIEE: 'Planifiée', EN_COURS: 'En cours', TERMINEE: 'Terminée' };

const OPERATEUR_LABEL = "o.matricule || ' - ' || o.nom || ' ' || o.prenom";

const resources = [
  // ------------------------------------------------------------ Production
  {
    name: 'lots',
    table: 'lot_production',
    pk: 'num_lot',
    label: 'Lots de production',
    singular: 'Lot de production',
    group: 'Production',
    icon: 'box',
    read: '*',
    write: ['RESP_PROD', 'OPERATEUR'],
    optionLabel: "t.num_lot || ' - ' || p.designation",
    optionFrom: 'lot_production t JOIN produit p ON p.reference = t.reference_produit',
    select: `SELECT t.*, l.libelle AS num_ligne__label, p.designation AS reference_produit__label,
               (SELECT COUNT(*) FROM participation_lot x WHERE x.num_lot = t.num_lot) AS nb_operateurs,
               (SELECT COUNT(*) FROM incident i WHERE i.num_lot = t.num_lot) AS nb_incidents
             FROM lot_production t
             JOIN ligne_fabrication l ON l.num_ligne = t.num_ligne
             JOIN produit p ON p.reference = t.reference_produit`,
    orderBy: 't.date_production DESC, t.num_lot DESC',
    search: ['t.num_lot', 'p.designation', 'l.libelle'],
    filters: [
      { name: 'num_ligne', label: 'Ligne', ref: 'lignes', sql: 't.num_ligne = ?' },
      { name: 'reference_produit', label: 'Produit', ref: 'produits', sql: 't.reference_produit = ?' },
    ],
    fields: [
      { name: 'num_lot', label: 'N° de lot', type: 'text', max: 30, readonlyOnEdit: true, placeholder: 'Généré automatiquement si vide' },
      { name: 'date_production', label: 'Date de production', type: 'date', required: true, default: 'today' },
      { name: 'num_ligne', label: 'Ligne de fabrication', type: 'ref', ref: 'lignes', required: true },
      { name: 'reference_produit', label: 'Produit fabriqué', type: 'ref', ref: 'produits', required: true },
      { name: 'quantite_produite', label: 'Quantité produite', type: 'int', min: 0, required: true },
      { name: 'observation', label: 'Observation', type: 'textarea', max: 500 },
    ],
    relations: [
      {
        name: 'operateurs', label: 'Ouvriers ayant œuvré sur le lot', type: 'multi', ref: 'operateurs',
        table: 'participation_lot', fk: 'num_lot', otherFk: 'matricule', required: true,
        labelSql: `SELECT ${OPERATEUR_LABEL} FROM operateur o WHERE o.matricule = ?`,
      },
    ],
    columns: [
      { name: 'num_lot', label: 'N° lot' },
      { name: 'date_production', label: 'Date', type: 'date' },
      { name: 'num_ligne', label: 'Ligne', type: 'ref' },
      { name: 'reference_produit', label: 'Produit', type: 'ref' },
      { name: 'quantite_produite', label: 'Quantité', type: 'int' },
      { name: 'nb_operateurs', label: 'Ouvriers', type: 'int' },
      { name: 'nb_incidents', label: 'Incidents', type: 'int', alertIfPositive: true },
    ],
    hooks: production.lotHooks,
  },
  {
    name: 'incidents',
    table: 'incident',
    pk: 'num_incident',
    autoPk: true,
    label: 'Incidents de production',
    singular: 'Incident',
    group: 'Production',
    icon: 'alert',
    read: '*',
    write: ['RESP_PROD', 'OPERATEUR', 'RESP_MAINT'],
    optionLabel: "'INC-' || t.num_incident",
    select: `SELECT t.*, t.num_lot AS num_lot__label, ti.libelle AS code_type__label,
               l.libelle AS ligne
             FROM incident t
             JOIN type_incident ti ON ti.code_type = t.code_type
             JOIN lot_production lp ON lp.num_lot = t.num_lot
             JOIN ligne_fabrication l ON l.num_ligne = lp.num_ligne`,
    orderBy: 't.date_incident DESC',
    search: ['t.num_lot', 'ti.libelle', 't.description', 'l.libelle'],
    filters: [{ name: 'code_type', label: "Type d'incident", ref: 'types-incident', sql: 't.code_type = ?' }],
    fields: [
      { name: 'num_incident', label: 'N° incident', type: 'int', auto: true },
      { name: 'date_incident', label: "Date et heure de l'incident", type: 'datetime', required: true, default: 'now' },
      { name: 'num_lot', label: 'Lot concerné', type: 'ref', ref: 'lots', required: true },
      { name: 'code_type', label: "Type d'incident", type: 'ref', ref: 'types-incident', required: true },
      { name: 'temps_arret', label: "Temps d'arrêt (minutes)", type: 'int', min: 0, required: true },
      { name: 'description', label: 'Description', type: 'textarea', max: 500 },
    ],
    columns: [
      { name: 'num_incident', label: 'N°', type: 'int' },
      { name: 'date_incident', label: 'Date', type: 'datetime' },
      { name: 'num_lot', label: 'Lot', type: 'ref' },
      { name: 'ligne', label: 'Ligne' },
      { name: 'code_type', label: 'Type', type: 'ref' },
      { name: 'temps_arret', label: "Temps d'arrêt", type: 'duration' },
      { name: 'description', label: 'Description' },
    ],
  },
  {
    name: 'produits',
    table: 'produit',
    pk: 'reference',
    label: 'Produits',
    singular: 'Produit',
    group: 'Production',
    icon: 'tag',
    read: '*',
    write: ['RESP_PROD'],
    optionLabel: "t.reference || ' - ' || t.designation",
    select: 'SELECT t.*, t.prix_vente_unitaire * t.quantite_stock AS valeur_stock FROM produit t',
    orderBy: 't.reference',
    search: ['t.reference', 't.designation'],
    fields: [
      { name: 'reference', label: 'Référence', type: 'text', required: true, max: 20, readonlyOnEdit: true },
      { name: 'designation', label: 'Désignation', type: 'text', required: true, max: 100 },
      { name: 'prix_vente_unitaire', label: 'Prix de vente unitaire (FCFA)', type: 'money', required: true, min: 0 },
      { name: 'quantite_stock', label: 'Quantité en stock', type: 'int', min: 0, default: 0 },
    ],
    columns: [
      { name: 'reference', label: 'Référence' },
      { name: 'designation', label: 'Désignation' },
      { name: 'prix_vente_unitaire', label: 'Prix unitaire', type: 'money' },
      { name: 'quantite_stock', label: 'Stock', type: 'int' },
      { name: 'valeur_stock', label: 'Valeur du stock', type: 'money' },
    ],
  },
  {
    name: 'types-incident',
    table: 'type_incident',
    pk: 'code_type',
    label: "Types d'incident",
    singular: "Type d'incident",
    group: 'Production',
    icon: 'list',
    read: '*',
    write: ['RESP_PROD'],
    optionLabel: "t.code_type || ' - ' || t.libelle",
    select: `SELECT t.*, (SELECT COUNT(*) FROM incident i WHERE i.code_type = t.code_type) AS nb_incidents
             FROM type_incident t`,
    orderBy: 't.code_type',
    search: ['t.code_type', 't.libelle'],
    fields: [
      { name: 'code_type', label: 'Code type', type: 'text', required: true, max: 10, readonlyOnEdit: true },
      { name: 'libelle', label: 'Libellé', type: 'text', required: true, max: 80 },
    ],
    columns: [
      { name: 'code_type', label: 'Code' },
      { name: 'libelle', label: 'Libellé' },
      { name: 'nb_incidents', label: "Nombre d'incidents", type: 'int' },
    ],
  },

  // ----------------------------------------------------------- Maintenance
  {
    name: 'interventions',
    table: 'intervention',
    pk: 'num_intervention',
    autoPk: true,
    label: 'Interventions de maintenance',
    singular: 'Intervention de maintenance',
    group: 'Maintenance',
    icon: 'wrench',
    read: '*',
    write: ['RESP_MAINT', 'OPERATEUR'],
    optionLabel: "'INT-' || t.num_intervention",
    select: `SELECT t.*, m.code || ' - ' || m.designation AS num_machine__label,
               (SELECT GROUP_CONCAT(o.prenom || ' ' || o.nom, ', ')
                  FROM intervention_operateur io JOIN operateur o ON o.matricule = io.matricule
                 WHERE io.num_intervention = t.num_intervention) AS intervenants,
               (SELECT COALESCE(SUM(c.quantite * p.prix_unitaire_ht), 0)
                  FROM consommation c JOIN piece p ON p.reference = c.ref_piece
                 WHERE c.num_intervention = t.num_intervention) AS cout_pieces
             FROM intervention t JOIN machine m ON m.num_machine = t.num_machine`,
    orderBy: 't.date_heure_debut DESC',
    search: ['m.code', 'm.designation', 't.description'],
    filters: [
      { name: 'statut', label: 'Statut', options: opt(STATUTS_INTERV), sql: 't.statut = ?' },
      { name: 'num_machine', label: 'Machine', ref: 'machines', sql: 't.num_machine = ?' },
    ],
    fields: [
      { name: 'num_intervention', label: 'N° intervention', type: 'int', auto: true },
      { name: 'num_machine', label: 'Machine', type: 'ref', ref: 'machines', required: true },
      { name: 'date_heure_debut', label: 'Date et heure de début', type: 'datetime', required: true, default: 'now' },
      { name: 'duree', label: 'Durée (minutes)', type: 'int', min: 0, required: true, default: 0 },
      { name: 'type_maintenance', label: 'Type de maintenance', type: 'select', options: opt(TYPES_MAINT), required: true, default: 'CORRECTIVE' },
      { name: 'statut', label: 'Statut', type: 'select', options: opt(STATUTS_INTERV), required: true, default: 'TERMINEE' },
      { name: 'description', label: 'Travaux réalisés / observations', type: 'textarea', max: 1000 },
    ],
    relations: [
      {
        name: 'operateurs', label: 'Opérateurs intervenants', type: 'multi', ref: 'operateurs',
        table: 'intervention_operateur', fk: 'num_intervention', otherFk: 'matricule', required: true,
        labelSql: `SELECT ${OPERATEUR_LABEL} FROM operateur o WHERE o.matricule = ?`,
      },
      {
        name: 'consommations', label: 'Pièces consommées', type: 'lines',
        table: 'consommation', fk: 'num_intervention',
        columns: [
          { name: 'ref_piece', label: 'Pièce', type: 'ref', ref: 'pieces', required: true,
            labelSql: "SELECT reference || ' - ' || libelle FROM piece WHERE reference = ?" },
          { name: 'quantite', label: 'Quantité', type: 'int', min: 1, required: true },
        ],
      },
    ],
    columns: [
      { name: 'num_intervention', label: 'N°', type: 'int' },
      { name: 'date_heure_debut', label: 'Début', type: 'datetime' },
      { name: 'num_machine', label: 'Machine', type: 'ref' },
      { name: 'type_maintenance', label: 'Type', type: 'select', options: opt(TYPES_MAINT) },
      { name: 'statut', label: 'Statut', type: 'badge', options: opt(STATUTS_INTERV) },
      { name: 'duree', label: 'Durée', type: 'duration' },
      { name: 'intervenants', label: 'Intervenants' },
      { name: 'cout_pieces', label: 'Coût pièces', type: 'money' },
    ],
    hooks: maintenance.interventionHooks,
  },
  {
    name: 'machines',
    table: 'machine',
    pk: 'num_machine',
    autoPk: true,
    label: 'Machines',
    singular: 'Machine',
    group: 'Maintenance',
    icon: 'cog',
    read: '*',
    write: ['RESP_MAINT'],
    optionLabel: "t.code || ' - ' || t.designation",
    select: `SELECT t.*, l.libelle AS num_ligne__label,
               (SELECT MAX(i.date_heure_debut) FROM intervention i WHERE i.num_machine = t.num_machine AND i.statut = 'TERMINEE') AS derniere_maintenance
             FROM machine t JOIN ligne_fabrication l ON l.num_ligne = t.num_ligne`,
    orderBy: 't.code',
    search: ['t.code', 't.designation', 't.marque'],
    filters: [
      { name: 'num_ligne', label: 'Ligne', ref: 'lignes', sql: 't.num_ligne = ?' },
      { name: 'etat', label: 'État', options: opt(ETATS_MACHINE), sql: 't.etat = ?' },
    ],
    fields: [
      { name: 'num_machine', label: 'N° machine', type: 'int', auto: true },
      { name: 'code', label: 'Code machine', type: 'text', required: true, max: 20 },
      { name: 'designation', label: 'Désignation', type: 'text', required: true, max: 100 },
      { name: 'marque', label: 'Marque / constructeur', type: 'text', max: 60 },
      { name: 'date_mise_service', label: 'Date de mise en service', type: 'date' },
      { name: 'etat', label: 'État', type: 'select', options: opt(ETATS_MACHINE), required: true, default: 'EN_SERVICE' },
      { name: 'num_ligne', label: 'Ligne de fabrication', type: 'ref', ref: 'lignes', required: true },
    ],
    columns: [
      { name: 'code', label: 'Code' },
      { name: 'designation', label: 'Désignation' },
      { name: 'marque', label: 'Marque' },
      { name: 'num_ligne', label: 'Ligne', type: 'ref' },
      { name: 'etat', label: 'État', type: 'badge', options: opt(ETATS_MACHINE) },
      { name: 'derniere_maintenance', label: 'Dernière maintenance', type: 'datetime' },
    ],
  },

  // ------------------------------------------------------ Stock & achats
  {
    name: 'pieces',
    table: 'piece',
    pk: 'reference',
    label: 'Pièces de rechange',
    singular: 'Pièce',
    group: 'Stock & achats',
    icon: 'nut',
    read: '*',
    write: ['MAGASINIER'],
    detailView: 'piece',
    optionLabel: "t.reference || ' - ' || t.libelle",
    select: `SELECT t.*,
               (SELECT COUNT(*) FROM piece_fournisseur pf WHERE pf.ref_piece = t.reference) AS nb_fournisseurs,
               (SELECT COUNT(*) FROM nomenclature n WHERE n.ref_composee = t.reference) AS nb_composants,
               CASE WHEN t.quantite_stock <= t.seuil_alerte THEN 1 ELSE 0 END AS sous_seuil
             FROM piece t`,
    orderBy: 't.reference',
    search: ['t.reference', 't.libelle'],
    filters: [{ name: 'sous_seuil', label: 'Stock', options: [{ value: '1', label: 'Sous le seuil d\'alerte' }], sql: 't.quantite_stock <= t.seuil_alerte AND 1 = ?' }],
    fields: [
      { name: 'reference', label: 'Référence', type: 'text', required: true, max: 20, readonlyOnEdit: true },
      { name: 'libelle', label: 'Libellé', type: 'text', required: true, max: 100 },
      { name: 'prix_unitaire_ht', label: 'Prix unitaire HT (FCFA)', type: 'money', required: true, min: 0 },
      { name: 'quantite_stock', label: 'Quantité en stock', type: 'int', min: 0, default: 0 },
      { name: 'seuil_alerte', label: "Seuil d'alerte", type: 'int', min: 0, default: 5 },
    ],
    columns: [
      { name: 'reference', label: 'Référence' },
      { name: 'libelle', label: 'Libellé' },
      { name: 'prix_unitaire_ht', label: 'Prix HT', type: 'money' },
      { name: 'quantite_stock', label: 'Stock', type: 'stock' },
      { name: 'seuil_alerte', label: 'Seuil', type: 'int' },
      { name: 'nb_fournisseurs', label: 'Fournisseurs', type: 'int' },
      { name: 'nb_composants', label: 'Composants', type: 'int' },
    ],
  },
  {
    name: 'achats',
    table: 'achat',
    pk: 'num_achat',
    autoPk: true,
    label: 'Achats de pièces',
    singular: 'Achat',
    group: 'Stock & achats',
    icon: 'cart',
    read: ['MAGASINIER', 'RESP_MAINT'],
    write: ['MAGASINIER'],
    optionLabel: "'ACH-' || t.num_achat",
    select: `SELECT t.*, p.reference || ' - ' || p.libelle AS ref_piece__label,
               f.raison_sociale AS code_fournisseur__label,
               t.quantite * t.prix_achat AS montant
             FROM achat t
             JOIN piece p ON p.reference = t.ref_piece
             JOIN fournisseur f ON f.code_fournisseur = t.code_fournisseur`,
    orderBy: 't.date_achat DESC, t.num_achat DESC',
    search: ['p.reference', 'p.libelle', 'f.raison_sociale'],
    filters: [
      { name: 'code_fournisseur', label: 'Fournisseur', ref: 'fournisseurs', sql: 't.code_fournisseur = ?' },
      { name: 'ref_piece', label: 'Pièce', ref: 'pieces', sql: 't.ref_piece = ?' },
    ],
    fields: [
      { name: 'num_achat', label: 'N° achat', type: 'int', auto: true },
      { name: 'date_achat', label: "Date d'achat", type: 'date', required: true, default: 'today' },
      { name: 'ref_piece', label: 'Pièce', type: 'ref', ref: 'pieces', required: true },
      { name: 'code_fournisseur', label: 'Fournisseur', type: 'ref', ref: 'fournisseurs', required: true },
      { name: 'quantite', label: 'Quantité achetée', type: 'int', min: 1, required: true },
      { name: 'prix_achat', label: "Prix d'achat unitaire HT (FCFA)", type: 'money', min: 0, required: true },
    ],
    columns: [
      { name: 'num_achat', label: 'N°', type: 'int' },
      { name: 'date_achat', label: 'Date', type: 'date' },
      { name: 'ref_piece', label: 'Pièce', type: 'ref' },
      { name: 'code_fournisseur', label: 'Fournisseur', type: 'ref' },
      { name: 'quantite', label: 'Qté', type: 'int' },
      { name: 'prix_achat', label: 'Prix unitaire', type: 'money' },
      { name: 'montant', label: 'Montant', type: 'money' },
    ],
    hooks: stock.achatHooks,
  },
  {
    name: 'fournisseurs',
    table: 'fournisseur',
    pk: 'code_fournisseur',
    label: 'Fournisseurs',
    singular: 'Fournisseur',
    group: 'Stock & achats',
    icon: 'truck',
    read: '*',
    write: ['MAGASINIER'],
    optionLabel: 't.raison_sociale',
    select: `SELECT t.*,
               (SELECT COUNT(*) FROM piece_fournisseur pf WHERE pf.code_fournisseur = t.code_fournisseur) AS nb_pieces,
               (SELECT MAX(a.date_achat) FROM achat a WHERE a.code_fournisseur = t.code_fournisseur) AS dernier_achat
             FROM fournisseur t`,
    orderBy: 't.raison_sociale',
    search: ['t.code_fournisseur', 't.raison_sociale', 't.adresse'],
    fields: [
      { name: 'code_fournisseur', label: 'Code fournisseur', type: 'text', required: true, max: 10, readonlyOnEdit: true },
      { name: 'raison_sociale', label: 'Raison sociale', type: 'text', required: true, max: 100 },
      { name: 'adresse', label: 'Adresse', type: 'text', max: 200 },
      { name: 'telephone', label: 'Téléphone', type: 'text', max: 25, pattern: '^[+0-9 ]{8,25}$' },
    ],
    columns: [
      { name: 'code_fournisseur', label: 'Code' },
      { name: 'raison_sociale', label: 'Raison sociale' },
      { name: 'adresse', label: 'Adresse' },
      { name: 'telephone', label: 'Téléphone' },
      { name: 'nb_pieces', label: 'Pièces', type: 'int' },
      { name: 'dernier_achat', label: 'Dernier achat', type: 'date' },
    ],
  },

  // ---------------------------------------------------------- Organisation
  {
    name: 'ateliers',
    table: 'atelier',
    pk: 'num_atelier',
    autoPk: true,
    label: 'Ateliers',
    singular: 'Atelier',
    group: 'Organisation',
    icon: 'factory',
    read: '*',
    write: ['RESP_PROD'],
    optionLabel: 't.libelle',
    select: `SELECT t.*, o.prenom || ' ' || o.nom AS matricule_responsable__label,
               (SELECT COUNT(*) FROM ligne_fabrication l WHERE l.num_atelier = t.num_atelier) AS nb_lignes
             FROM atelier t LEFT JOIN operateur o ON o.matricule = t.matricule_responsable`,
    orderBy: 't.num_atelier',
    search: ['t.libelle', 'o.nom', 'o.prenom'],
    fields: [
      { name: 'num_atelier', label: 'N° atelier', type: 'int', auto: true },
      { name: 'libelle', label: 'Libellé', type: 'text', required: true, max: 80 },
      { name: 'matricule_responsable', label: "Responsable de l'atelier", type: 'ref', ref: 'operateurs' },
    ],
    columns: [
      { name: 'num_atelier', label: 'N°', type: 'int' },
      { name: 'libelle', label: 'Libellé' },
      { name: 'matricule_responsable', label: 'Responsable', type: 'ref' },
      { name: 'nb_lignes', label: 'Lignes', type: 'int' },
    ],
  },
  {
    name: 'lignes',
    table: 'ligne_fabrication',
    pk: 'num_ligne',
    autoPk: true,
    label: 'Lignes de fabrication',
    singular: 'Ligne de fabrication',
    group: 'Organisation',
    icon: 'line',
    read: '*',
    write: ['RESP_PROD'],
    optionLabel: "'L' || t.num_ligne || ' - ' || t.libelle",
    select: `SELECT t.*, a.libelle AS num_atelier__label,
               (SELECT COUNT(*) FROM machine m WHERE m.num_ligne = t.num_ligne) AS nb_machines
             FROM ligne_fabrication t JOIN atelier a ON a.num_atelier = t.num_atelier`,
    orderBy: 't.num_ligne',
    search: ['t.libelle', 'a.libelle'],
    filters: [{ name: 'num_atelier', label: 'Atelier', ref: 'ateliers', sql: 't.num_atelier = ?' }],
    fields: [
      { name: 'num_ligne', label: 'N° ligne', type: 'int', auto: true },
      { name: 'libelle', label: 'Libellé', type: 'text', required: true, max: 80 },
      { name: 'num_atelier', label: 'Atelier', type: 'ref', ref: 'ateliers', required: true },
      { name: 'nb_operateurs_necessaires', label: "Nombre d'opérateurs nécessaires", type: 'int', min: 1, required: true },
    ],
    columns: [
      { name: 'num_ligne', label: 'N°', type: 'int' },
      { name: 'libelle', label: 'Libellé' },
      { name: 'num_atelier', label: 'Atelier', type: 'ref' },
      { name: 'nb_operateurs_necessaires', label: 'Opérateurs nécessaires', type: 'int' },
      { name: 'nb_machines', label: 'Machines', type: 'int' },
    ],
  },
  {
    name: 'equipes',
    table: 'equipe',
    pk: 'num_equipe',
    autoPk: true,
    label: 'Équipes',
    singular: 'Équipe',
    group: 'Organisation',
    icon: 'users',
    read: '*',
    write: ['RESP_PROD'],
    optionLabel: 't.libelle',
    select: `SELECT t.*, o.prenom || ' ' || o.nom AS matricule_responsable__label,
               (SELECT COUNT(*) FROM operateur x WHERE x.num_equipe = t.num_equipe) AS nb_operateurs
             FROM equipe t LEFT JOIN operateur o ON o.matricule = t.matricule_responsable`,
    orderBy: 't.num_equipe',
    search: ['t.libelle'],
    fields: [
      { name: 'num_equipe', label: 'N° équipe', type: 'int', auto: true },
      { name: 'libelle', label: 'Libellé', type: 'text', required: true, max: 80 },
      { name: 'matricule_responsable', label: 'Collaborateur responsable', type: 'ref', ref: 'operateurs',
        help: "Le responsable doit être membre de l'équipe" },
    ],
    columns: [
      { name: 'num_equipe', label: 'N°', type: 'int' },
      { name: 'libelle', label: 'Libellé' },
      { name: 'matricule_responsable', label: 'Responsable', type: 'ref' },
      { name: 'nb_operateurs', label: 'Effectif', type: 'int' },
    ],
    hooks: production.equipeHooks,
  },
  {
    name: 'operateurs',
    table: 'operateur',
    pk: 'matricule',
    label: 'Opérateurs',
    singular: 'Opérateur',
    group: 'Organisation',
    icon: 'user',
    read: '*',
    write: ['RESP_PROD'],
    optionLabel: "t.matricule || ' - ' || t.nom || ' ' || t.prenom",
    select: `SELECT t.*, e.libelle AS num_equipe__label FROM operateur t JOIN equipe e ON e.num_equipe = t.num_equipe`,
    orderBy: 't.nom, t.prenom',
    search: ['t.matricule', 't.nom', 't.prenom'],
    filters: [{ name: 'num_equipe', label: 'Équipe', ref: 'equipes', sql: 't.num_equipe = ?' }],
    fields: [
      { name: 'matricule', label: 'Matricule', type: 'text', required: true, max: 15, readonlyOnEdit: true },
      { name: 'nom', label: 'Nom', type: 'text', required: true, max: 60 },
      { name: 'prenom', label: 'Prénom(s)', type: 'text', required: true, max: 80 },
      { name: 'date_entree', label: "Date d'entrée dans la société", type: 'date', required: true, notFuture: true },
      { name: 'num_equipe', label: 'Équipe', type: 'ref', ref: 'equipes', required: true },
    ],
    columns: [
      { name: 'matricule', label: 'Matricule' },
      { name: 'nom', label: 'Nom' },
      { name: 'prenom', label: 'Prénom(s)' },
      { name: 'date_entree', label: "Date d'entrée", type: 'date' },
      { name: 'num_equipe', label: 'Équipe', type: 'ref' },
    ],
  },

  // -------------------------------------------------------- Administration
  {
    name: 'utilisateurs',
    table: 'utilisateur',
    pk: 'id',
    autoPk: true,
    label: 'Utilisateurs',
    singular: 'Utilisateur',
    group: 'Administration',
    icon: 'shield',
    read: ['ADMIN'],
    write: ['ADMIN'],
    optionLabel: 't.login',
    select: `SELECT t.id, t.login, t.nom_complet, t.role, t.matricule, t.actif, t.derniere_connexion,
               o.nom || ' ' || o.prenom AS matricule__label
             FROM utilisateur t LEFT JOIN operateur o ON o.matricule = t.matricule`,
    hiddenColumns: ['mot_de_passe'],
    orderBy: 't.login',
    search: ['t.login', 't.nom_complet'],
    fields: [
      { name: 'id', label: 'Id', type: 'int', auto: true },
      { name: 'login', label: 'Identifiant de connexion', type: 'text', required: true, max: 40, pattern: '^[a-zA-Z0-9._-]{3,40}$' },
      { name: 'nom_complet', label: 'Nom complet', type: 'text', required: true, max: 100 },
      { name: 'role', label: 'Rôle', type: 'select', options: opt(ROLES), required: true, default: 'OPERATEUR' },
      { name: 'matricule', label: 'Opérateur associé', type: 'ref', ref: 'operateurs' },
      { name: 'actif', label: 'Compte actif', type: 'bool', default: 1 },
      { name: 'mot_de_passe', label: 'Mot de passe', type: 'password', requiredOnCreate: true, min: 8,
        help: 'Laisser vide pour conserver le mot de passe actuel' },
    ],
    columns: [
      { name: 'login', label: 'Identifiant' },
      { name: 'nom_complet', label: 'Nom complet' },
      { name: 'role', label: 'Rôle', type: 'select', options: opt(ROLES) },
      { name: 'matricule', label: 'Opérateur', type: 'ref' },
      { name: 'actif', label: 'Actif', type: 'bool' },
      { name: 'derniere_connexion', label: 'Dernière connexion', type: 'datetime' },
    ],
    hooks: securite.utilisateurHooks,
  },
];

const byName = Object.fromEntries(resources.map((r) => [r.name, r]));

module.exports = { resources, byName, ETATS_MACHINE, STATUTS_INTERV, TYPES_MAINT };
