'use strict';

const { HttpError } = require('../core/http');
const { transaction } = require('../db/database');

/**
 * Règles de gestion du stock de pièces et des achats.
 *  RG-S1 : un achat augmente le stock de la pièce et mémorise le prix
 *          et la date d'achat (historique des prix).
 *  RG-S2 : le fournisseur d'un achat devient automatiquement un fournisseur
 *          de la pièce.
 *  RG-S3 : le prix unitaire HT de la pièce est aligné sur le dernier prix d'achat.
 *  RG-S4 : nomenclature - une pièce ne peut pas entrer dans sa propre
 *          composition, ni directement ni indirectement (pas de cycle).
 */

function ajusterStockPiece(db, ref, delta) {
  if (!delta) return;
  const p = db.prepare('SELECT libelle, quantite_stock FROM piece WHERE reference = ?').get(ref);
  if (p.quantite_stock + delta < 0) {
    throw new HttpError(422, `Impossible : le stock de « ${p.libelle} » deviendrait négatif`);
  }
  db.prepare('UPDATE piece SET quantite_stock = quantite_stock + ? WHERE reference = ?').run(delta, ref);
}

function alignerPrix(db, ref) {
  const last = db
    .prepare('SELECT prix_achat FROM achat WHERE ref_piece = ? ORDER BY date_achat DESC, num_achat DESC LIMIT 1')
    .get(ref);
  if (last) db.prepare('UPDATE piece SET prix_unitaire_ht = ? WHERE reference = ?').run(last.prix_achat, ref);
}

const achatHooks = {
  afterWrite({ db, op, before, after }) {
    if (op === 'create') {
      ajusterStockPiece(db, after.ref_piece, after.quantite);
    } else if (op === 'update') {
      if (before.ref_piece !== after.ref_piece) {
        ajusterStockPiece(db, before.ref_piece, -before.quantite);
        ajusterStockPiece(db, after.ref_piece, after.quantite);
        alignerPrix(db, before.ref_piece);
      } else {
        ajusterStockPiece(db, after.ref_piece, after.quantite - before.quantite);
      }
    } else {
      ajusterStockPiece(db, before.ref_piece, -before.quantite);
      alignerPrix(db, before.ref_piece);
      return;
    }
    db.prepare('INSERT OR IGNORE INTO piece_fournisseur (ref_piece, code_fournisseur) VALUES (?, ?)').run(
      after.ref_piece,
      after.code_fournisseur
    );
    alignerPrix(db, after.ref_piece);
  },
};

// ------------------------------------------------------------- nomenclature

function getNomenclature(db, ref) {
  const piece = db.prepare('SELECT * FROM piece WHERE reference = ?').get(ref);
  if (!piece) throw new HttpError(404, 'Pièce introuvable');

  const composants = db
    .prepare(
      `SELECT n.ref_composant AS reference, p.libelle, n.quantite, p.quantite_stock, p.prix_unitaire_ht
         FROM nomenclature n JOIN piece p ON p.reference = n.ref_composant
        WHERE n.ref_composee = ? ORDER BY p.libelle`
    )
    .all(ref);

  const utiliseeDans = db
    .prepare(
      `SELECT n.ref_composee AS reference, p.libelle, n.quantite
         FROM nomenclature n JOIN piece p ON p.reference = n.ref_composee
        WHERE n.ref_composant = ? ORDER BY p.libelle`
    )
    .all(ref);

  // "explosion" de la nomenclature : besoins totaux en pièces élémentaires
  const explosion = db
    .prepare(
      `WITH RECURSIVE arbre(ref, qte, niveau) AS (
          SELECT ref_composant, quantite, 1 FROM nomenclature WHERE ref_composee = ?
          UNION ALL
          SELECT n.ref_composant, a.qte * n.quantite, a.niveau + 1
            FROM nomenclature n JOIN arbre a ON n.ref_composee = a.ref
           WHERE a.niveau < 10
       )
       SELECT a.ref AS reference, p.libelle, SUM(a.qte) AS quantite_totale, MAX(a.niveau) AS niveau
         FROM arbre a JOIN piece p ON p.reference = a.ref
        GROUP BY a.ref ORDER BY niveau, p.libelle`
    )
    .all(ref);

  return { piece, composants, utiliseeDans, explosion };
}

function creeraitUnCycle(db, composee, composant) {
  if (composee === composant) return true;
  // la pièce composée figure-t-elle parmi les descendants du composant ?
  const row = db
    .prepare(
      `WITH RECURSIVE desc(ref) AS (
          SELECT ref_composant FROM nomenclature WHERE ref_composee = ?
          UNION
          SELECT n.ref_composant FROM nomenclature n JOIN desc d ON n.ref_composee = d.ref
       )
       SELECT 1 AS trouve FROM desc WHERE ref = ? LIMIT 1`
    )
    .get(composant, composee);
  return !!row;
}

function ajouterComposant(db, composee, { ref_composant, quantite }) {
  const q = Number(quantite);
  if (!ref_composant) throw new HttpError(422, 'Choisissez une pièce composant', { ref_composant: 'Obligatoire' });
  if (!Number.isInteger(q) || q <= 0) throw new HttpError(422, 'Quantité invalide', { quantite: 'Entier > 0' });
  const exists = db.prepare('SELECT 1 FROM piece WHERE reference = ?');
  if (!exists.get(composee) || !exists.get(ref_composant)) throw new HttpError(404, 'Pièce introuvable');
  if (creeraitUnCycle(db, composee, ref_composant)) {
    throw new HttpError(422, 'Ajout refusé : cela créerait une boucle dans la nomenclature');
  }
  db.prepare(
    `INSERT INTO nomenclature (ref_composee, ref_composant, quantite) VALUES (?, ?, ?)
     ON CONFLICT (ref_composee, ref_composant) DO UPDATE SET quantite = excluded.quantite`
  ).run(composee, ref_composant, q);
  return getNomenclature(db, composee);
}

function retirerComposant(db, composee, composant) {
  db.prepare('DELETE FROM nomenclature WHERE ref_composee = ? AND ref_composant = ?').run(composee, composant);
  return getNomenclature(db, composee);
}

// ------------------------------------------------- fournisseurs d'une pièce

function getFournisseursPiece(db, ref) {
  const fournisseurs = db
    .prepare(
      `SELECT f.code_fournisseur, f.raison_sociale, f.telephone,
              (SELECT COUNT(*) FROM achat a WHERE a.ref_piece = pf.ref_piece AND a.code_fournisseur = f.code_fournisseur) AS nb_achats,
              (SELECT MIN(a.prix_achat) FROM achat a WHERE a.ref_piece = pf.ref_piece AND a.code_fournisseur = f.code_fournisseur) AS prix_min,
              (SELECT a.prix_achat FROM achat a WHERE a.ref_piece = pf.ref_piece AND a.code_fournisseur = f.code_fournisseur
                ORDER BY a.date_achat DESC LIMIT 1) AS dernier_prix
         FROM piece_fournisseur pf JOIN fournisseur f ON f.code_fournisseur = pf.code_fournisseur
        WHERE pf.ref_piece = ? ORDER BY f.raison_sociale`
    )
    .all(ref);
  const historique = db
    .prepare(
      `SELECT a.num_achat, a.date_achat, a.prix_achat, a.quantite, f.raison_sociale
         FROM achat a JOIN fournisseur f ON f.code_fournisseur = a.code_fournisseur
        WHERE a.ref_piece = ? ORDER BY a.date_achat DESC, a.num_achat DESC`
    )
    .all(ref);
  return { fournisseurs, historique };
}

function lierFournisseur(db, ref, code) {
  const okP = db.prepare('SELECT 1 FROM piece WHERE reference = ?').get(ref);
  const okF = db.prepare('SELECT 1 FROM fournisseur WHERE code_fournisseur = ?').get(code);
  if (!okP || !okF) throw new HttpError(404, 'Pièce ou fournisseur introuvable');
  db.prepare('INSERT OR IGNORE INTO piece_fournisseur (ref_piece, code_fournisseur) VALUES (?, ?)').run(ref, code);
  return getFournisseursPiece(db, ref);
}

function delierFournisseur(db, ref, code) {
  transaction(db, () => {
    db.prepare('DELETE FROM piece_fournisseur WHERE ref_piece = ? AND code_fournisseur = ?').run(ref, code);
  });
  return getFournisseursPiece(db, ref);
}

module.exports = {
  achatHooks,
  getNomenclature,
  ajouterComposant,
  retirerComposant,
  creeraitUnCycle,
  getFournisseursPiece,
  lierFournisseur,
  delierFournisseur,
};
