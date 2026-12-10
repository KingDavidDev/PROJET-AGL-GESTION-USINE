# GestUsine : gestion de la production et de la maintenance d'une usine

Projet de l'**Atelier Génie Logiciel**, TWIN 2, ESATIC (année 2026-2027).

Le sujet porte sur l'informatisation d'une usine : ateliers, lignes de fabrication, lots de
production, opérateurs et équipes, incidents, maintenance des machines, stock de pièces,
fournisseurs et nomenclature. Le dépôt rassemble tout le travail du groupe : l'analyse,
la conception UML et Merise, le suivi Scrum, le prototype web et le rapport final.

![Tableau de bord du prototype](03_Rapport/captures/C02_tableau_de_bord.png)

## Contenu du dépôt

| Dossier | Contenu |
|---|---|
| [`01_Analyse_Conception/`](01_Analyse_Conception) | Les 18 diagrammes (cas d'utilisation, séquence, classes, MCD, activité, états, déploiement…), le MLD et le script SQL du MPD (MySQL) |
| [`02_Prototype_GestUsine/`](02_Prototype_GestUsine) | Le prototype : application web Node.js + SQLite |
| [`03_Rapport/`](03_Rapport) | Le rapport complet (Word et PDF) et les captures d'écran de l'application |
| [`04_Gestion_Agile_Scrum/`](04_Gestion_Agile_Scrum) | Le Product Backlog (27 user stories), le découpage en sprints et le burndown |

## Réponses aux questions du sujet

Toutes les réponses se trouvent dans le [rapport](03_Rapport/Rapport_Projet_GestUsine_TWIN2.pdf) :

| Question | Rapport | Diagramme(s) |
|---|---|---|
| Q1. Description textuelle des fonctionnalités | §3.2 | — |
| Q2. Diagramme de cas d'utilisation global | §6.2 | [03_Cas_utilisation_global](01_Analyse_Conception/diagrammes/03_Cas_utilisation_global.png) |
| Q3. Diagrammes de cas d'utilisation spécifiques | §6.3 | [production](01_Analyse_Conception/diagrammes/04_CU_specifique_production.png), [maintenance](01_Analyse_Conception/diagrammes/05_CU_specifique_maintenance.png), [stock](01_Analyse_Conception/diagrammes/06_CU_specifique_stock.png) |
| Q4. Scénarios textuels | §6.4 | — |
| Q5. Diagrammes de séquence | chapitre 7 | [07](01_Analyse_Conception/diagrammes/07_Sequence_authentification.png), [08](01_Analyse_Conception/diagrammes/08_Sequence_enregistrer_lot.png), [09](01_Analyse_Conception/diagrammes/09_Sequence_declarer_incident.png), [10](01_Analyse_Conception/diagrammes/10_Sequence_intervention_maintenance.png) |
| Q6. Diagramme de classes | §8.1 | [11_Diagramme_de_classes](01_Analyse_Conception/diagrammes/11_Diagramme_de_classes.png), [12_MCD](01_Analyse_Conception/diagrammes/12_MCD_PowerAMC.png) |

## Le prototype en bref

- **Production** : lots (ligne, produit, opérateurs, quantité), produits et stock.
- **Incidents** : déclaration par type, lot concerné, temps d'arrêt.
- **Maintenance** : interventions préventives et correctives, opérateurs, pièces consommées,
  mise à jour automatique de l'état des machines.
- **Stock de pièces** : nomenclature des pièces composées, fournisseurs, historique des prix d'achat,
  alertes de seuil.
- **Tableau de bord** : production sur 14 jours, arrêts par type, état du parc, MTTR.
- **Sécurité** : connexion, cinq profils (administrateur, responsable de production,
  responsable maintenance, opérateur, magasinier) et droits par profil.

**Technologies** : Node.js (22.5 ou plus récent), SQLite intégré (`node:sqlite`),
HTML/CSS/JavaScript côté navigateur. Aucune dépendance externe.

### Lancer l'application

```bash
cd 02_Prototype_GestUsine
npm start
```

Ouvrir ensuite http://localhost:3000. Au premier lancement, la base est créée et remplie
avec les données d'une usine fictive. Les comptes de démonstration sont indiqués dans le
[README du prototype](02_Prototype_GestUsine/README.md).

### Lancer les tests

```bash
cd 02_Prototype_GestUsine
npm test
```

## Méthode de travail

Le projet a été mené en **Scrum** avec des sprints d'une semaine. Le backlog a été priorisé
avec la méthode MoSCoW et suivi sur iceScrum. Le détail (rôles, plan de release, burndown,
risques) est dans la partie 2 du rapport.

## Captures d'écran

| Connexion | Fiche d'intervention | Nomenclature |
|---|---|---|
| ![Connexion](03_Rapport/captures/C01_connexion.png) | ![Intervention](03_Rapport/captures/C07_fiche_intervention.png) | ![Nomenclature](03_Rapport/captures/C10_nomenclature.png) |

## Équipe

- NOM Prénom
- NOM Prénom
- NOM Prénom

Encadreur : NOM Prénom
