'use strict';

/**
 * Jeu de données de démonstration (usine de fabrication d'emballages PET).
 * Les données sont fictives. Les dates sont calculées par rapport au jour
 * du chargement pour que le tableau de bord soit toujours "vivant".
 *
 *   node src/db/seed.js      -> réinitialise la base data/gestusine.db
 */

const { hashPassword } = require('../core/auth');
const { transaction } = require('./database');

// générateur pseudo-aléatoire reproductible (mêmes données à chaque seed)
function rng(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function localIso(d) {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString();
}
const isoDate = (d) => localIso(d).slice(0, 10);
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const MOT_DE_PASSE_DEMO = 'gestusine2026';

function seed(db) {
  const rand = rng(2026);
  const between = (min, max) => Math.floor(min + rand() * (max - min + 1));
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const pickN = (arr, n) => {
    const copy = [...arr];
    const out = [];
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
    return out;
  };
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  transaction(db, () => {
    for (const t of [
      'utilisateur', 'consommation', 'intervention_operateur', 'intervention', 'achat',
      'piece_fournisseur', 'fournisseur', 'nomenclature', 'piece', 'incident', 'type_incident',
      'participation_lot', 'lot_production', 'produit', 'machine', 'ligne_fabrication', 'atelier',
    ]) {
      db.exec(`DELETE FROM ${t}`);
    }
    db.exec('UPDATE equipe SET matricule_responsable = NULL; DELETE FROM operateur; DELETE FROM equipe;');
    db.exec("DELETE FROM sqlite_sequence");

    // ---------------------------------------------------------- équipes
    const equipes = [
      [1, 'Équipe A - poste du matin (6h-14h)'],
      [2, "Équipe B - poste d'après-midi (14h-22h)"],
      [3, 'Équipe C - poste de nuit (22h-6h)'],
      [4, 'Équipe maintenance'],
    ];
    const insEq = db.prepare('INSERT INTO equipe (num_equipe, libelle) VALUES (?, ?)');
    equipes.forEach((e) => insEq.run(...e));

    // -------------------------------------------------------- opérateurs
    const operateurs = [
      ['MAT-001', 'KOUASSI', 'Jean-Marc', '2014-02-03', 1],
      ['MAT-002', 'KONÉ', 'Aminata', '2016-09-12', 1],
      ['MAT-003', 'YAO', 'Kouadio Serge', '2013-05-20', 1],
      ['MAT-004', 'TRAORÉ', 'Mariam', '2021-01-11', 1],
      ['MAT-005', 'BAMBA', 'Ibrahim', '2015-03-02', 2],
      ['MAT-006', "N'GUESSAN", 'Akissi Florence', '2012-10-01', 2],
      ['MAT-007', 'DIABATÉ', 'Moussa', '2019-06-17', 2],
      ['MAT-008', 'COULIBALY', 'Fatou', '2022-04-04', 2],
      ['MAT-009', 'KONAN', 'Hervé', '2017-11-06', 3],
      ['MAT-010', 'AKA', 'Esther', '2020-02-24', 3],
      ['MAT-011', 'TANO', 'Didier', '2018-08-13', 3],
      ['MAT-012', 'KOUAMÉ', 'Prisca', '2023-03-01', 3],
      ['MAT-013', 'SORO', 'Lacina', '2011-07-04', 4],
      ['MAT-014', 'GNAGNE', 'Rose-Marie', '2018-01-15', 4],
      ['MAT-015', 'DOUMBIA', 'Seydou', '2016-05-09', 4],
      ['MAT-016', 'ASSI', 'Brice', '2024-09-02', 4],
    ];
    const insOp = db.prepare(
      'INSERT INTO operateur (matricule, nom, prenom, date_entree, num_equipe) VALUES (?, ?, ?, ?, ?)'
    );
    operateurs.forEach((o) => insOp.run(...o));
    const respEq = db.prepare('UPDATE equipe SET matricule_responsable = ? WHERE num_equipe = ?');
    respEq.run('MAT-002', 1);
    respEq.run('MAT-005', 2);
    respEq.run('MAT-009', 3);
    respEq.run('MAT-013', 4);
    const membres = (eq) => operateurs.filter((o) => o[4] === eq).map((o) => o[0]);

    // ---------------------------------------------------- ateliers / lignes
    const insAt = db.prepare('INSERT INTO atelier (num_atelier, libelle, matricule_responsable) VALUES (?, ?, ?)');
    insAt.run(1, 'Atelier Soufflage PET', 'MAT-001');
    insAt.run(2, 'Atelier Injection plastique', 'MAT-003');
    insAt.run(3, 'Atelier Conditionnement et emballage', 'MAT-006');

    const lignes = [
      [1, 'Soufflage bouteilles 1,5 L', 4, 1, ['PET-150'], [8000, 14000]],
      [2, 'Soufflage bouteilles 0,5 L', 3, 1, ['PET-050'], [6000, 10000]],
      [3, 'Injection de préformes', 3, 2, ['PRF-28G'], [20000, 35000]],
      [4, 'Injection de bouchons', 2, 2, ['BCH-28B', 'BCH-28R'], [40000, 60000]],
      [5, 'Étiquetage et fardelage', 4, 3, ['FARD-615'], [800, 1500]],
    ];
    const insLi = db.prepare(
      'INSERT INTO ligne_fabrication (num_ligne, libelle, nb_operateurs_necessaires, num_atelier) VALUES (?, ?, ?, ?)'
    );
    lignes.forEach((l) => insLi.run(l[0], l[1], l[2], l[3]));

    // ----------------------------------------------------------- machines
    const machines = [
      ['SOUF-01', 'Souffleuse rotative 8 moules', 'Sidel', '2019-03-12', 'EN_SERVICE', 1],
      ['FOUR-01', 'Four de chauffe des préformes', 'Sidel', '2019-03-12', 'EN_SERVICE', 1],
      ['COMP-01', 'Compresseur haute pression 40 bar', 'Atlas Copco', '2018-11-05', 'EN_SERVICE', 1],
      ['CONV-01', 'Convoyeur à air bouteilles', 'Gebo', '2019-04-01', 'EN_SERVICE', 1],
      ['SOUF-02', 'Souffleuse linéaire 4 moules', 'SMI', '2021-06-21', 'EN_SERVICE', 2],
      ['INJ-01', 'Presse à injection 300 t', 'Husky', '2017-09-18', 'EN_SERVICE', 3],
      ['REFR-01', "Groupe froid (refroidisseur d'eau)", 'Carrier', '2017-09-18', 'EN_SERVICE', 3],
      ['BROY-01', 'Broyeur de déchets plastiques', 'Rapid', '2020-01-27', 'EN_SERVICE', 3],
      ['INJ-02', 'Presse à injection 150 t', 'Engel', '2016-02-08', 'EN_MAINTENANCE', 4],
      ['DOS-01', 'Doseur de colorant', 'Movacolor', '2022-05-16', 'EN_SERVICE', 4],
      ['ETIQ-01', 'Étiqueteuse rotative', 'Krones', '2020-10-12', 'EN_SERVICE', 5],
      ['FARD-01', 'Fardeleuse sous film rétractable', 'Smipack', '2020-10-12', 'EN_PANNE', 5],
    ];
    const insMa = db.prepare(
      'INSERT INTO machine (code, designation, marque, date_mise_service, etat, num_ligne) VALUES (?, ?, ?, ?, ?, ?)'
    );
    machines.forEach((m) => insMa.run(...m));
    const idMachine = (code) => machines.findIndex((m) => m[0] === code) + 1;

    // ----------------------------------------------------------- produits
    const produits = [
      ['PET-150', 'Bouteille PET 1,5 L transparente', 45, 186400],
      ['PET-050', 'Bouteille PET 0,5 L transparente', 30, 92300],
      ['PRF-28G', 'Préforme PET 28 g col PCO 1881', 22, 412000],
      ['BCH-28B', 'Bouchon PEHD 28 mm bleu', 8, 655000],
      ['BCH-28R', 'Bouchon PEHD 28 mm rouge', 8, 240000],
      ['FARD-615', 'Fardeau 6 x 1,5 L filmé', 320, 3850],
    ];
    const insPr = db.prepare(
      'INSERT INTO produit (reference, designation, prix_vente_unitaire, quantite_stock) VALUES (?, ?, ?, ?)'
    );
    produits.forEach((p) => insPr.run(...p));

    // ----------------------------------------------------- types d'incident
    const types = [
      ['MEC', 'Panne mécanique', 30, [30, 240]],
      ['ELE', 'Panne électrique', 20, [20, 180]],
      ['ENE', "Coupure d'électricité (réseau)", 15, [15, 120]],
      ['MAT', 'Défaut de matière première', 10, [20, 90]],
      ['QUA', 'Non-conformité qualité', 10, [10, 60]],
      ['APP', "Rupture d'approvisionnement", 8, [30, 300]],
      ['HUM', 'Absence ou erreur opérateur', 7, [10, 45]],
    ];
    const insTy = db.prepare('INSERT INTO type_incident (code_type, libelle) VALUES (?, ?)');
    types.forEach((t) => insTy.run(t[0], t[1]));
    const tirageType = () => {
      let r = rand() * 100;
      for (const t of types) {
        if ((r -= t[2]) <= 0) return t;
      }
      return types[0];
    };

    // ------------------------------------------------- lots et incidents
    const insLot = db.prepare(
      `INSERT INTO lot_production (num_lot, date_production, quantite_produite, observation, num_ligne, reference_produit)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insPart = db.prepare('INSERT INTO participation_lot (num_lot, matricule) VALUES (?, ?)');
    const insInc = db.prepare(
      'INSERT INTO incident (date_incident, temps_arret, description, num_lot, code_type) VALUES (?, ?, ?, ?, ?)'
    );
    const descriptions = {
      MEC: ['Blocage du convoyeur en sortie machine', 'Casse courroie entraînement', 'Moule mal verrouillé, arrêt sécurité', 'Bruit anormal roulement, arrêt préventif'],
      ELE: ['Défaut variateur moteur principal', 'Capteur de présence défaillant', 'Disjonction armoire électrique'],
      ENE: ['Coupure secteur, redémarrage de la ligne', 'Baisse de tension, arrêt des fours'],
      MAT: ['Granulés PET humides, défaut d\'aspect', 'Lot de préformes non conforme du fournisseur'],
      QUA: ['Bouteilles déformées au contrôle', 'Épaisseur de paroi hors tolérance', 'Étiquettes mal positionnées'],
      APP: ['Attente de préformes', 'Rupture de film rétractable', 'Manque de colorant'],
      HUM: ['Retard de prise de poste', 'Mauvais réglage au changement de format'],
    };

    let nbLots = 0;
    for (let j = 45; j >= 0; j--) {
      const jour = addDays(today, -j);
      if (jour.getDay() === 0) continue; // pas de production le dimanche
      const d = isoDate(jour);
      for (const l of lignes) {
        if (rand() > 0.82) continue;
        const [numLigne, , nbOps, , prods, [qmin, qmax]] = l;
        const seq = String(numLigne).padStart(2, '0');
        const numLot = `LOT-${d.replace(/-/g, '').slice(2)}-${seq}`;
        const quantite = Math.round(between(qmin, qmax) / 50) * 50;
        insLot.run(numLot, d, quantite, null, numLigne, pick(prods));
        const equipe = between(1, 3);
        for (const m of pickN(membres(equipe), Math.min(nbOps, 4))) insPart.run(numLot, m);
        nbLots++;

        if (rand() < 0.18) {
          const t = tirageType();
          const h = String(between(6, 21)).padStart(2, '0');
          const mn = String(between(0, 59)).padStart(2, '0');
          insInc.run(`${d}T${h}:${mn}`, between(t[3][0], t[3][1]), pick(descriptions[t[0]]), numLot, t[0]);
        }
      }
    }

    // ------------------------------------------------------------- pièces
    const pieces = [
      ['ROUL-6205', 'Roulement à billes 6205-2RS', 4500, 24, 10],
      ['ROUL-6305', 'Roulement à billes 6305-2RS', 6800, 12, 6],
      ['COUR-A42', 'Courroie trapézoïdale A42', 7500, 8, 4],
      ['COUR-SPZ', 'Courroie SPZ 1250', 9800, 3, 4],
      ['JNT-OR30', 'Joint torique NBR diamètre 30', 650, 120, 40],
      ['JNT-OR50', 'Joint torique NBR diamètre 50', 900, 35, 40],
      ['RESS-12', 'Ressort de compression 12 mm', 1200, 60, 20],
      ['RES-500', 'Résistance chauffante 500 W', 28000, 6, 4],
      ['LAMP-IR', 'Lampe infrarouge de four 2,5 kW', 45000, 4, 6],
      ['EV-24V', 'Électrovanne 5/2 24 V DC', 52000, 5, 3],
      ['CAPT-M18', 'Capteur inductif M18', 18500, 9, 4],
      ['CONT-24', 'Contacteur 24 V 25 A', 21000, 7, 3],
      ['FUS-10A', 'Fusible céramique 10 A', 350, 150, 50],
      ['FLT-AIR', 'Cartouche filtre à air compresseur', 38000, 2, 3],
      ['HUILE-68', 'Huile hydraulique ISO VG 68 (bidon 20 L)', 65000, 6, 2],
      ['BUSE-INJ', "Buse d'injection presse 300 t", 145000, 2, 1],
      ['VERIN-50', 'Vérin pneumatique diamètre 50 course 100', 85000, 3, 2],
      ['KIT-TSO', 'Kit de réparation tête de soufflage', 120000, 2, 2],
    ];
    const insPi = db.prepare(
      'INSERT INTO piece (reference, libelle, prix_unitaire_ht, quantite_stock, seuil_alerte) VALUES (?, ?, ?, ?, ?)'
    );
    pieces.forEach((p) => insPi.run(...p));

    const insNom = db.prepare('INSERT INTO nomenclature (ref_composee, ref_composant, quantite) VALUES (?, ?, ?)');
    insNom.run('VERIN-50', 'JNT-OR30', 2);
    insNom.run('VERIN-50', 'JNT-OR50', 1);
    insNom.run('VERIN-50', 'RESS-12', 1);
    insNom.run('KIT-TSO', 'VERIN-50', 1);
    insNom.run('KIT-TSO', 'JNT-OR30', 4);
    insNom.run('KIT-TSO', 'RESS-12', 2);
    insNom.run('KIT-TSO', 'EV-24V', 1);

    // ------------------------------------------------- fournisseurs / achats
    const fournisseurs = [
      ['F001', 'Abidjan Industrie Services SARL', 'Zone industrielle de Yopougon, Abidjan', '+225 27 23 46 12 80'],
      ['F002', 'Technipièces Treichville', 'Boulevard de Marseille, Treichville, Abidjan', '+225 27 21 24 56 31'],
      ['F003', 'CI Roulements et Transmissions', 'Zone portuaire de Vridi, Abidjan', '+225 27 21 27 88 40'],
      ['F004', 'Électro-Pro Distribution', 'Avenue Chardy, Plateau, Abidjan', '+225 27 20 31 77 09'],
      ['F005', 'Hydrau-Lagune SA', 'Zone industrielle de Koumassi, Abidjan', '+225 27 21 36 50 14'],
      ['F006', 'Pneumatic Services CI', 'Riviera 3, Cocody, Abidjan', '+225 07 07 45 32 18'],
    ];
    const insFo = db.prepare(
      'INSERT INTO fournisseur (code_fournisseur, raison_sociale, adresse, telephone) VALUES (?, ?, ?, ?)'
    );
    fournisseurs.forEach((f) => insFo.run(...f));

    const sources = {
      'ROUL-6205': ['F003', 'F001'], 'ROUL-6305': ['F003'], 'COUR-A42': ['F003', 'F002'],
      'COUR-SPZ': ['F003'], 'JNT-OR30': ['F002', 'F005'], 'JNT-OR50': ['F002', 'F005'],
      'RESS-12': ['F002'], 'RES-500': ['F004', 'F001'], 'LAMP-IR': ['F001'], 'EV-24V': ['F006', 'F004'],
      'CAPT-M18': ['F004'], 'CONT-24': ['F004'], 'FUS-10A': ['F004', 'F002'], 'FLT-AIR': ['F001'],
      'HUILE-68': ['F005'], 'BUSE-INJ': ['F001'], 'VERIN-50': ['F006'], 'KIT-TSO': ['F001', 'F006'],
    };
    const insPf = db.prepare('INSERT INTO piece_fournisseur (ref_piece, code_fournisseur) VALUES (?, ?)');
    const insAch = db.prepare(
      'INSERT INTO achat (date_achat, prix_achat, quantite, ref_piece, code_fournisseur) VALUES (?, ?, ?, ?, ?)'
    );
    const achats = [];
    for (const p of pieces) {
      const [ref, , prix, , seuil] = p;
      for (const f of sources[ref]) insPf.run(ref, f);
      const nb = between(2, 4);
      for (let k = 0; k < nb; k++) {
        const date = isoDate(addDays(today, -between(5, 240)));
        const variation = 1 + (rand() * 0.16 - 0.1);
        const pa = Math.round((prix * variation) / 50) * 50;
        achats.push([date, pa, Math.max(1, seuil * between(1, 3)), ref, pick(sources[ref])]);
      }
    }
    achats.sort((a, b) => a[0].localeCompare(b[0])).forEach((a) => insAch.run(...a));
    // le prix de la pièce correspond au dernier prix d'achat (RG-S3)
    db.exec(`UPDATE piece SET prix_unitaire_ht = COALESCE((SELECT a.prix_achat FROM achat a
              WHERE a.ref_piece = piece.reference ORDER BY a.date_achat DESC, a.num_achat DESC LIMIT 1), prix_unitaire_ht)`);

    // ------------------------------------------------------- interventions
    const insInt = db.prepare(
      `INSERT INTO intervention (date_heure_debut, duree, type_maintenance, statut, description, num_machine)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insIO = db.prepare('INSERT INTO intervention_operateur (num_intervention, matricule) VALUES (?, ?)');
    const insCo = db.prepare('INSERT INTO consommation (num_intervention, ref_piece, quantite) VALUES (?, ?, ?)');
    const maint = membres(4);

    const modeles = [
      ['CONV-01', 'CORRECTIVE', 'Remplacement du roulement côté moteur du convoyeur et graissage', [['ROUL-6205', 2]]],
      ['FOUR-01', 'CORRECTIVE', 'Changement de deux lampes IR grillées, réglage du profil de chauffe', [['LAMP-IR', 2]]],
      ['INJ-01', 'CORRECTIVE', 'Fuite d\'huile sur le vérin de fermeture : remplacement des joints', [['JNT-OR50', 2], ['JNT-OR30', 4]]],
      ['COMP-01', 'PREVENTIVE', 'Entretien 2000 h : remplacement cartouche filtre, contrôle des purges', [['FLT-AIR', 1]]],
      ['SOUF-01', 'CORRECTIVE', 'Électrovanne de soufflage défectueuse remplacée, essais OK', [['EV-24V', 1]]],
      ['SOUF-02', 'PREVENTIVE', 'Contrôle des moules, nettoyage et lubrification des axes', []],
      ['ETIQ-01', 'CORRECTIVE', 'Capteur de présence bouteille HS, remplacé et réglé', [['CAPT-M18', 1]]],
      ['INJ-02', 'PREVENTIVE', 'Vidange partielle huile hydraulique et remplacement des filtres', [['HUILE-68', 1]]],
      ['FARD-01', 'CORRECTIVE', 'Contacteur du tunnel de rétraction remplacé', [['CONT-24', 1], ['FUS-10A', 3]]],
      ['REFR-01', 'PREVENTIVE', 'Nettoyage du condenseur et contrôle de la charge en fluide', []],
      ['BROY-01', 'CORRECTIVE', 'Courroie d\'entraînement cassée, remplacement', [['COUR-A42', 1]]],
      ['SOUF-01', 'PREVENTIVE', 'Remplacement préventif des résistances de chauffe moules', [['RES-500', 2]]],
      ['SOUF-01', 'CORRECTIVE', 'Révision de la tête de soufflage n°3 avec kit de réparation', [['KIT-TSO', 1]]],
    ];

    let num = 0;
    for (let k = 0; k < 24; k++) {
      const m = modeles[k % modeles.length];
      const jour = addDays(today, -between(2, 60));
      const h = String(between(7, 18)).padStart(2, '0');
      num++;
      insInt.run(`${isoDate(jour)}T${h}:${pick(['00', '15', '30', '45'])}`, between(30, 240), m[1], 'TERMINEE', m[2], idMachine(m[0]));
      for (const op of pickN(maint, between(1, 2))) insIO.run(num, op);
      for (const [ref, q] of m[3]) insCo.run(num, ref, q);
    }
    // intervention en cours sur la presse INJ-02
    num++;
    insInt.run(`${isoDate(today)}T08:30`, 0, 'CORRECTIVE', 'EN_COURS', 'Défaut de pression hydraulique, recherche de panne en cours', idMachine('INJ-02'));
    insIO.run(num, 'MAT-013');
    insIO.run(num, 'MAT-015');
    // interventions planifiées
    const planifs = [
      [3, 'COMP-01', 'Entretien préventif 4000 h du compresseur'],
      [5, 'FARD-01', 'Remplacement de la résistance du tunnel de rétraction (pièce commandée)'],
      [9, 'SOUF-01', 'Maintenance préventive trimestrielle de la souffleuse'],
    ];
    for (const [dj, code, desc] of planifs) {
      num++;
      insInt.run(`${isoDate(addDays(today, dj))}T07:00`, 0, 'PREVENTIVE', 'PLANIFIEE', desc, idMachine(code));
      insIO.run(num, pick(maint));
    }

    // -------------------------------------------------------- utilisateurs
    const insU = db.prepare(
      'INSERT INTO utilisateur (login, mot_de_passe, nom_complet, role, matricule) VALUES (?, ?, ?, ?, ?)'
    );
    insU.run('admin', hashPassword(MOT_DE_PASSE_DEMO), 'Administrateur système', 'ADMIN', null);
    insU.run('resp.prod', hashPassword(MOT_DE_PASSE_DEMO), 'Jean-Marc KOUASSI', 'RESP_PROD', 'MAT-001');
    insU.run('resp.maint', hashPassword(MOT_DE_PASSE_DEMO), 'Lacina SORO', 'RESP_MAINT', 'MAT-013');
    insU.run('operateur', hashPassword(MOT_DE_PASSE_DEMO), 'Mariam TRAORÉ', 'OPERATEUR', 'MAT-004');
    insU.run('magasinier', hashPassword(MOT_DE_PASSE_DEMO), 'Paul ESSOH', 'MAGASINIER', null);

    console.log(`Données de démonstration chargées : ${nbLots} lots, ${num} interventions, ${achats.length} achats.`);
  });
}

module.exports = { seed, MOT_DE_PASSE_DEMO };

// exécution directe : node src/db/seed.js
if (require.main === module) {
  const config = require('../config');
  const { openDatabase } = require('./database');
  const db = openDatabase(config.dbFile);
  seed(db);
  db.close();
}
