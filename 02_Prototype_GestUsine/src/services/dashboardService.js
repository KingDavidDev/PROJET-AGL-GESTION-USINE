'use strict';

/**
 * Indicateurs du tableau de bord (production, arrêts, maintenance, stock).
 * Toutes les périodes sont calculées par rapport à la date du jour.
 */

function isoDate(d) {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 10);
}

function getDashboard(db, { jours = 30 } = {}) {
  const fin = new Date();
  const debut = new Date();
  debut.setDate(fin.getDate() - (jours - 1));
  const d0 = isoDate(debut);
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);

  const prod = one(
    'SELECT COUNT(*) AS nb_lots, COALESCE(SUM(quantite_produite), 0) AS quantite FROM lot_production WHERE date_production >= ?',
    d0
  );
  const inc = one(
    `SELECT COUNT(*) AS nb, COALESCE(SUM(temps_arret), 0) AS arret
       FROM incident WHERE substr(date_incident, 1, 10) >= ?`,
    d0
  );
  const interv = one(
    `SELECT SUM(statut = 'EN_COURS') AS en_cours, SUM(statut = 'PLANIFIEE') AS planifiees,
            SUM(statut = 'TERMINEE' AND substr(date_heure_debut, 1, 10) >= ?) AS terminees
       FROM intervention`,
    d0
  );
  const sousSeuil = one('SELECT COUNT(*) AS n FROM piece WHERE quantite_stock <= seuil_alerte').n;
  const machines = all(
    `SELECT etat, COUNT(*) AS n FROM machine GROUP BY etat ORDER BY n DESC`
  );

  // production des 14 derniers jours (jours sans production inclus)
  const d14 = new Date();
  d14.setDate(d14.getDate() - 13);
  const rows = all(
    `SELECT date_production AS jour, SUM(quantite_produite) AS quantite, COUNT(*) AS nb_lots
       FROM lot_production WHERE date_production >= ? GROUP BY date_production`,
    isoDate(d14)
  );
  const map = new Map(rows.map((r) => [r.jour, r]));
  const productionParJour = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(d14);
    d.setDate(d14.getDate() + i);
    const k = isoDate(d);
    productionParJour.push({ jour: k, quantite: map.get(k)?.quantite || 0, nb_lots: map.get(k)?.nb_lots || 0 });
  }

  const arretsParType = all(
    `SELECT ti.code_type, ti.libelle, COUNT(i.num_incident) AS nb, COALESCE(SUM(i.temps_arret), 0) AS minutes
       FROM type_incident ti
       LEFT JOIN incident i ON i.code_type = ti.code_type AND substr(i.date_incident, 1, 10) >= ?
      GROUP BY ti.code_type ORDER BY minutes DESC`,
    d0
  );

  const productionParLigne = all(
    `SELECT l.num_ligne, l.libelle, COALESCE(SUM(lp.quantite_produite), 0) AS quantite,
            (SELECT COALESCE(SUM(i.temps_arret), 0) FROM incident i JOIN lot_production x ON x.num_lot = i.num_lot
              WHERE x.num_ligne = l.num_ligne AND substr(i.date_incident, 1, 10) >= ?) AS arret
       FROM ligne_fabrication l
       LEFT JOIN lot_production lp ON lp.num_ligne = l.num_ligne AND lp.date_production >= ?
      GROUP BY l.num_ligne ORDER BY l.num_ligne`,
    d0,
    d0
  );

  const derniersIncidents = all(
    `SELECT i.num_incident, i.date_incident, i.temps_arret, ti.libelle AS type, i.num_lot, l.libelle AS ligne
       FROM incident i
       JOIN type_incident ti ON ti.code_type = i.code_type
       JOIN lot_production lp ON lp.num_lot = i.num_lot
       JOIN ligne_fabrication l ON l.num_ligne = lp.num_ligne
      ORDER BY i.date_incident DESC LIMIT 6`
  );

  const alertesStock = all(
    `SELECT reference, libelle, quantite_stock, seuil_alerte FROM piece
      WHERE quantite_stock <= seuil_alerte ORDER BY quantite_stock - seuil_alerte LIMIT 6`
  );

  const prochainesInterventions = all(
    `SELECT i.num_intervention, i.date_heure_debut, i.statut, i.type_maintenance, m.code, m.designation
       FROM intervention i JOIN machine m ON m.num_machine = i.num_machine
      WHERE i.statut IN ('PLANIFIEE', 'EN_COURS') ORDER BY i.date_heure_debut LIMIT 6`
  );

  // MTTR simplifié : durée moyenne des interventions correctives terminées
  const mttr = one(
    `SELECT ROUND(AVG(duree)) AS m FROM intervention
      WHERE statut = 'TERMINEE' AND type_maintenance = 'CORRECTIVE' AND substr(date_heure_debut, 1, 10) >= ?`,
    d0
  ).m;

  return {
    periode: { debut: d0, fin: isoDate(fin), jours },
    kpi: {
      nb_lots: prod.nb_lots,
      quantite_produite: prod.quantite,
      nb_incidents: inc.nb,
      temps_arret: inc.arret,
      interventions_en_cours: interv.en_cours || 0,
      interventions_planifiees: interv.planifiees || 0,
      interventions_terminees: interv.terminees || 0,
      pieces_sous_seuil: sousSeuil,
      mttr: mttr || 0,
    },
    machines,
    productionParJour,
    arretsParType,
    productionParLigne,
    derniersIncidents,
    alertesStock,
    prochainesInterventions,
  };
}

module.exports = { getDashboard };
