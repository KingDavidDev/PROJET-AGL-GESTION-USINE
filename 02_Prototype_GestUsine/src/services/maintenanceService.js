'use strict';

const { HttpError } = require('../core/http');

/**
 * Règles de gestion de la maintenance.
 *  RG-M1 : une intervention porte sur une seule machine et est réalisée
 *          par un ou plusieurs opérateurs.
 *  RG-M2 : les pièces consommées sont déduites du stock ; on refuse
 *          l'enregistrement si le stock est insuffisant.
 *  RG-M3 : une intervention "Terminée" ne peut pas commencer dans le futur
 *          et doit avoir une durée strictement positive.
 *  RG-M4 : l'état de la machine suit l'intervention (En cours -> machine
 *          "En maintenance", Terminée -> machine remise "En service").
 */

function maintenant() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function totaux(lines) {
  const m = new Map();
  for (const l of lines || []) m.set(l.ref_piece, (m.get(l.ref_piece) || 0) + Number(l.quantite));
  return m;
}

function appliquerConsommations(db, avant, apres) {
  const a = totaux(avant);
  const b = totaux(apres);
  const refs = new Set([...a.keys(), ...b.keys()]);
  const getPiece = db.prepare('SELECT libelle, quantite_stock FROM piece WHERE reference = ?');
  const maj = db.prepare('UPDATE piece SET quantite_stock = quantite_stock - ? WHERE reference = ?');

  for (const ref of refs) {
    const delta = (b.get(ref) || 0) - (a.get(ref) || 0); // > 0 : on consomme davantage
    if (!delta) continue;
    const p = getPiece.get(ref);
    if (!p) throw new HttpError(422, `Pièce ${ref} introuvable`);
    if (delta > p.quantite_stock) {
      throw new HttpError(
        422,
        `Stock insuffisant pour « ${p.libelle} » (${ref}) : ${p.quantite_stock} disponible(s), ${delta} demandé(s)`
      );
    }
    maj.run(delta, ref);
  }
}

function synchroniserEtatMachine(db, intervention) {
  const m = db.prepare('SELECT etat FROM machine WHERE num_machine = ?').get(intervention.num_machine);
  if (!m || m.etat === 'HORS_SERVICE') return;
  if (intervention.statut === 'EN_COURS') {
    db.prepare("UPDATE machine SET etat = 'EN_MAINTENANCE' WHERE num_machine = ?").run(intervention.num_machine);
  } else if (intervention.statut === 'TERMINEE' && (m.etat === 'EN_MAINTENANCE' || m.etat === 'EN_PANNE')) {
    // on ne remet en service que s'il ne reste pas d'autre intervention en cours
    const autre = db
      .prepare("SELECT 1 FROM intervention WHERE num_machine = ? AND statut = 'EN_COURS' AND num_intervention <> ?")
      .get(intervention.num_machine, intervention.num_intervention);
    if (!autre) db.prepare("UPDATE machine SET etat = 'EN_SERVICE' WHERE num_machine = ?").run(intervention.num_machine);
  }
}

const interventionHooks = {
  validate({ data, before, errors }) {
    const statut = data.statut ?? before?.statut;
    const debut = data.date_heure_debut ?? before?.date_heure_debut;
    const duree = data.duree ?? before?.duree;
    if (statut === 'TERMINEE') {
      if (debut && debut > maintenant()) {
        errors.date_heure_debut = 'Une intervention terminée ne peut pas commencer dans le futur';
      }
      if (!duree || duree <= 0) errors.duree = 'Indiquez la durée réelle de l\'intervention';
    }
  },

  afterWrite({ db, op, before, after }) {
    if (op === 'delete') {
      appliquerConsommations(db, before.consommations, []);
      return;
    }
    appliquerConsommations(db, before ? before.consommations : [], after.consommations);
    synchroniserEtatMachine(db, after);
  },
};

module.exports = { interventionHooks, appliquerConsommations };
