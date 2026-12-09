# GestUsine

Application web de gestion de la production et de la maintenance d'une usine.
Projet de l'Atelier Génie Logiciel - TWIN 2 - ESATIC (année 2026-2027).

GestUsine couvre l'ensemble du sujet :

- organisation de l'usine : ateliers, lignes de fabrication, machines, équipes et opérateurs ;
- production : lots de production (ouvriers, ligne, produit, date), produits et stock ;
- incidents de production : type d'incident, lot concerné, temps d'arrêt ;
- maintenance : interventions sur les machines (opérateurs, début, durée), pièces consommées ;
- stock de pièces : nomenclature (pièces composées), fournisseurs, historique des prix et dates d'achat ;
- tableau de bord (production, arrêts, état du parc, alertes de stock) et export CSV ;
- authentification et droits par profil (administrateur, responsable de production,
  responsable maintenance, opérateur, magasinier).

## Prérequis

- Node.js **22.5 ou plus récent** (le projet utilise le module natif `node:sqlite`).
- Aucune dépendance à installer : pas de `npm install` nécessaire.

## Lancement

```bash
cd 02_Prototype_GestUsine
npm start
```

Puis ouvrir http://localhost:3000 dans le navigateur.

Au premier lancement, la base `data/gestusine.db` est créée et remplie avec des données
de démonstration (usine d'emballages PET fictive). Pour repartir de zéro :

```bash
npm run seed
```

## Comptes de démonstration

Tous les comptes utilisent le mot de passe : `gestusine2026`

| Identifiant  | Profil                    |
|--------------|---------------------------|
| admin        | Administrateur            |
| resp.prod    | Responsable de production |
| resp.maint   | Responsable maintenance   |
| operateur    | Opérateur                 |
| magasinier   | Magasinier                |

## Tests

```bash
npm test
```

26 tests automatisés (module `node:test`) : règles de gestion (stock, nomenclature,
maintenance, équipes), sécurité (hachage, blocage après 5 échecs, changement de mot de passe) et API REST (droits par rôle,
codes HTTP, export CSV).

## Architecture

```
02_Prototype_GestUsine/
├── server.js                 point d'entrée (serveur HTTP)
├── src/
│   ├── app.js                aiguillage API / fichiers statiques, gestion des erreurs
│   ├── config.js             paramètres (port, base, durée de session)
│   ├── resources.js          description déclarative des entités (champs, droits, listes)
│   ├── core/
│   │   ├── router.js         routeur REST
│   │   ├── crud.js           moteur CRUD générique (validation, relations, transactions)
│   │   ├── auth.js           sessions, hachage scrypt, contrôle d'accès par rôle
│   │   └── http.js           utilitaires HTTP (JSON, CSV, cookies)
│   ├── services/             règles de gestion (production, maintenance, stock, sécurité, tableau de bord)
│   ├── routes/api.js         définition des routes de l'API
│   └── db/                   schéma SQL, connexion SQLite, données de démonstration
├── public/                   interface web (HTML, CSS, JavaScript modules)
└── tests/                    tests unitaires et d'intégration
```

Architecture 3-tiers : navigateur (SPA en JavaScript) → API REST JSON (Node.js) → base SQLite.

## Principales routes de l'API

| Méthode | Route                                   | Rôle                                   |
|---------|-----------------------------------------|----------------------------------------|
| POST    | /api/auth/login                         | connexion                              |
| POST    | /api/auth/logout                        | déconnexion                            |
| POST    | /api/auth/mot-de-passe                  | changement de son mot de passe         |
| GET     | /api/meta                               | ressources accessibles selon le profil |
| GET     | /api/dashboard                          | indicateurs du tableau de bord         |
| GET     | /api/{ressource}                        | liste (paramètres `q`, filtres, `format=csv`) |
| GET     | /api/{ressource}/{id}                   | détail                                 |
| POST    | /api/{ressource}                        | création                               |
| PUT     | /api/{ressource}/{id}                   | modification                           |
| DELETE  | /api/{ressource}/{id}                   | suppression                            |
| GET/POST/DELETE | /api/pieces/{ref}/nomenclature  | composition d'une pièce                |
| GET/POST/DELETE | /api/pieces/{ref}/fournisseurs  | fournisseurs d'une pièce et historique des prix |

Ressources : `lots`, `incidents`, `produits`, `types-incident`, `interventions`, `machines`,
`pieces`, `achats`, `fournisseurs`, `ateliers`, `lignes`, `equipes`, `operateurs`, `utilisateurs`.
