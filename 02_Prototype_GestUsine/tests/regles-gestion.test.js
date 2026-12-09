'use strict';

// Tests unitaires des règles de gestion (exécution : npm test)
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const { openDatabase } = require('../src/db/database');
const { seed } = require('../src/db/seed');
const crud = require('../src/core/crud');
const { byName } = require('../src/resources');
const stock = require('../src/services/stockService');
const auth = require('../src/core/auth');
const securite = require('../src/services/securiteService');

let db;
const silence = console.log;

beforeEach(() => {
  console.log = () => {};
  db = openDatabase(':memory:');
  seed(db);
  console.log = silence;
});

const stockPiece = (ref) => db.prepare('SELECT quantite_stock FROM piece WHERE reference = ?').get(ref).quantite_stock;
const stockProduit = (ref) => db.prepare('SELECT quantite_stock FROM produit WHERE reference = ?').get(ref).quantite_stock;
const etatMachine = (num) => db.prepare('SELECT etat FROM machine WHERE num_machine = ?').get(num).etat;

describe('Production', () => {
  test('RG-P3 : un nouveau lot augmente le stock du produit', () => {
    const avant = stockProduit('PET-050');
    const lot = crud.create(db, byName.lots, {
      date_production: '2026-12-01', num_ligne: 2, reference_produit: 'PET-050',
      quantite_produite: 7000, operateurs: ['MAT-001', 'MAT-002'],
    });
    assert.match(lot.num_lot, /^LOT-261201-\d{2}$/);
    assert.equal(lot.operateurs.length, 2);
    assert.equal(stockProduit('PET-050'), avant + 7000);

    crud.update(db, byName.lots, lot.num_lot, { quantite_produite: 6500 });
    assert.equal(stockProduit('PET-050'), avant + 6500);

    crud.remove(db, byName.lots, lot.num_lot);
    assert.equal(stockProduit('PET-050'), avant);
  });

  test('RG-P2 : un lot sans ouvrier est refusé', () => {
    assert.throws(
      () => crud.create(db, byName.lots, { date_production: '2026-12-01', num_ligne: 1, reference_produit: 'PET-150', quantite_produite: 10 }),
      (err) => err.status === 422 && !!err.details.operateurs
    );
  });

  test('RG-P4 : le responsable d\'équipe doit en être membre', () => {
    // MAT-005 appartient à l'équipe 2, pas à l'équipe 1
    assert.throws(
      () => crud.update(db, byName.equipes, 1, { matricule_responsable: 'MAT-005' }),
      (err) => err.status === 422 && !!err.details.matricule_responsable
    );
    const ok = crud.update(db, byName.equipes, 1, { matricule_responsable: 'MAT-003' });
    assert.equal(ok.matricule_responsable, 'MAT-003');
  });

  test('un incident concerne obligatoirement un lot existant', () => {
    assert.throws(
      () => crud.create(db, byName.incidents, { date_incident: '2026-12-01T10:00', num_lot: 'LOT-INEXISTANT', code_type: 'MEC', temps_arret: 30 }),
      (err) => err.status === 422 && !!err.details.num_lot
    );
  });
});

describe('Maintenance', () => {
  const base = {
    num_machine: 1, date_heure_debut: '2026-12-01T09:00', duree: 60,
    type_maintenance: 'CORRECTIVE', statut: 'TERMINEE', operateurs: ['MAT-013'],
  };

  test('RG-M2 : les pièces consommées sont déduites du stock', () => {
    const avant = stockPiece('ROUL-6205');
    const it = crud.create(db, byName.interventions, { ...base, consommations: [{ ref_piece: 'ROUL-6205', quantite: 3 }] });
    assert.equal(stockPiece('ROUL-6205'), avant - 3);

    crud.update(db, byName.interventions, it.num_intervention, { consommations: [{ ref_piece: 'ROUL-6205', quantite: 1 }] });
    assert.equal(stockPiece('ROUL-6205'), avant - 1);

    crud.remove(db, byName.interventions, it.num_intervention);
    assert.equal(stockPiece('ROUL-6205'), avant);
  });

  test('RG-M2 : stock insuffisant -> refus et aucune modification (transaction)', () => {
    const avantStock = stockPiece('BUSE-INJ');
    const avantNb = crud.list(db, byName.interventions).length;
    assert.throws(
      () => crud.create(db, byName.interventions, { ...base, consommations: [{ ref_piece: 'BUSE-INJ', quantite: 99 }] }),
      (err) => err.status === 422 && /Stock insuffisant/.test(err.message)
    );
    assert.equal(stockPiece('BUSE-INJ'), avantStock);
    assert.equal(crud.list(db, byName.interventions).length, avantNb);
  });

  test('RG-M3 : une intervention terminée ne peut pas être datée dans le futur', () => {
    assert.throws(
      () => crud.create(db, byName.interventions, { ...base, date_heure_debut: '2099-01-01T08:00' }),
      (err) => err.status === 422 && !!err.details.date_heure_debut
    );
  });

  test("RG-M4 : l'état de la machine suit l'intervention", () => {
    const it = crud.create(db, byName.interventions, { ...base, num_machine: 2, statut: 'EN_COURS', duree: 0 });
    assert.equal(etatMachine(2), 'EN_MAINTENANCE');
    crud.update(db, byName.interventions, it.num_intervention, { statut: 'TERMINEE', duree: 45 });
    assert.equal(etatMachine(2), 'EN_SERVICE');
  });

  test('RG-M1 : au moins un opérateur intervenant', () => {
    assert.throws(
      () => crud.create(db, byName.interventions, { ...base, operateurs: [] }),
      (err) => err.status === 422 && !!err.details.operateurs
    );
  });
});

describe('Stock et achats', () => {
  test('RG-S1/S2/S3 : un achat augmente le stock, lie le fournisseur et met à jour le prix', () => {
    const avant = stockPiece('CAPT-M18');
    crud.create(db, byName.achats, { date_achat: '2026-12-08', ref_piece: 'CAPT-M18', code_fournisseur: 'F001', quantite: 5, prix_achat: 17900 });
    assert.equal(stockPiece('CAPT-M18'), avant + 5);
    const p = db.prepare('SELECT prix_unitaire_ht FROM piece WHERE reference = ?').get('CAPT-M18');
    assert.equal(p.prix_unitaire_ht, 17900);
    const lien = db.prepare('SELECT 1 FROM piece_fournisseur WHERE ref_piece = ? AND code_fournisseur = ?').get('CAPT-M18', 'F001');
    assert.ok(lien);
  });

  test('RG-S4 : la nomenclature refuse les boucles', () => {
    // KIT-TSO contient déjà VERIN-50 : VERIN-50 ne peut pas contenir KIT-TSO
    assert.throws(() => stock.ajouterComposant(db, 'VERIN-50', { ref_composant: 'KIT-TSO', quantite: 1 }), (e) => e.status === 422);
    assert.throws(() => stock.ajouterComposant(db, 'JNT-OR30', { ref_composant: 'JNT-OR30', quantite: 1 }), (e) => e.status === 422);
    const n = stock.ajouterComposant(db, 'VERIN-50', { ref_composant: 'FUS-10A', quantite: 2 });
    assert.ok(n.composants.some((c) => c.reference === 'FUS-10A' && c.quantite === 2));
  });

  test('nomenclature éclatée : quantités cumulées sur plusieurs niveaux', () => {
    const { explosion } = stock.getNomenclature(db, 'KIT-TSO');
    const joint = explosion.find((x) => x.reference === 'JNT-OR30');
    assert.equal(joint.quantite_totale, 6); // 4 directs + 2 via le vérin
  });

  test('une pièce utilisée dans un achat ne peut pas être supprimée', () => {
    assert.throws(() => crud.remove(db, byName.pieces, 'ROUL-6205'), (e) => e.status === 409);
  });
});

describe('Sécurité', () => {
  test('les mots de passe sont hachés (scrypt + sel)', () => {
    const h1 = auth.hashPassword('secret-123');
    const h2 = auth.hashPassword('secret-123');
    assert.notEqual(h1, h2);
    assert.ok(auth.verifyPassword('secret-123', h1));
    assert.ok(!auth.verifyPassword('mauvais', h1));
  });

  test('authentification : échec puis blocage après 5 tentatives', () => {
    for (let i = 0; i < 5; i++) {
      assert.throws(() => securite.authentifier(db, 'magasinier', 'faux'), (e) => e.status === 401);
    }
    assert.throws(() => securite.authentifier(db, 'magasinier', 'faux'), (e) => e.status === 429);
  });

  test('validation : champs obligatoires et formats', () => {
    assert.throws(
      () => crud.create(db, byName.fournisseurs, { code_fournisseur: 'F099', telephone: 'abc' }),
      (e) => e.status === 422 && !!e.details.raison_sociale && !!e.details.telephone
    );
  });
});
