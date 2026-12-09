'use strict';

const { HttpError } = require('../core/http');

/**
 * Règles de gestion liées à la production.
 *  RG-P1 : un lot concerne une seule ligne et un seul produit.
 *  RG-P2 : un lot est réalisé par au moins un ouvrier.
 *  RG-P3 : l'enregistrement d'un lot augmente le stock du produit fabriqué
 *          (et sa suppression/modification corrige le stock).
 *  RG-P4 : le responsable d'une équipe doit être membre de cette équipe.
 */

function ajusterStockProduit(db, reference, delta) {
  if (!delta) return;
  const p = db.prepare('SELECT designation, quantite_stock FROM produit WHERE reference = ?').get(reference);
  if (!p) throw new HttpError(422, `Produit ${reference} introuvable`);
  if (p.quantite_stock + delta < 0) {
    throw new HttpError(
      422,
      `Stock insuffisant pour le produit « ${p.designation} » : la correction rendrait le stock négatif`
    );
  }
  db.prepare('UPDATE produit SET quantite_stock = quantite_stock + ? WHERE reference = ?').run(delta, reference);
}

function genererNumeroLot(db, dateProduction) {
  const d = (dateProduction || new Date().toISOString().slice(0, 10)).replace(/-/g, '').slice(2);
  const prefix = `LOT-${d}-`;
  const row = db
    .prepare('SELECT num_lot FROM lot_production WHERE num_lot LIKE ? ORDER BY num_lot DESC LIMIT 1')
    .get(prefix + '%');
  const next = row ? Number(row.num_lot.slice(prefix.length)) + 1 : 1;
  return prefix + String(next).padStart(2, '0');
}

const lotHooks = {
  validate({ db, data, isCreate, errors }) {
    if (isCreate && !data.num_lot) {
      data.num_lot = genererNumeroLot(db, data.date_production);
    }
    if (data.num_lot && !/^[A-Za-z0-9-]+$/.test(data.num_lot)) {
      errors.num_lot = 'Lettres, chiffres et tirets uniquement';
    }
  },

  afterWrite({ db, op, before, after }) {
    if (op === 'create') {
      ajusterStockProduit(db, after.reference_produit, after.quantite_produite);
    } else if (op === 'update') {
      if (before.reference_produit !== after.reference_produit) {
        ajusterStockProduit(db, before.reference_produit, -before.quantite_produite);
        ajusterStockProduit(db, after.reference_produit, after.quantite_produite);
      } else {
        ajusterStockProduit(db, after.reference_produit, after.quantite_produite - before.quantite_produite);
      }
    } else if (op === 'delete') {
      ajusterStockProduit(db, before.reference_produit, -before.quantite_produite);
    }
  },
};

const equipeHooks = {
  validate({ db, data, isCreate, before, errors }) {
    if (!data.matricule_responsable) return;
    if (isCreate) {
      errors.matricule_responsable = "Créez d'abord l'équipe et affectez-lui des opérateurs";
      return;
    }
    const op = db.prepare('SELECT num_equipe FROM operateur WHERE matricule = ?').get(data.matricule_responsable);
    if (!op || op.num_equipe !== before.num_equipe) {
      errors.matricule_responsable = "Le responsable doit être membre de l'équipe";
    }
  },
};

module.exports = { lotHooks, equipeHooks, ajusterStockProduit, genererNumeroLot };
