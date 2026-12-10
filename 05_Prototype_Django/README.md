# GestUsine : version Django (portage expérimental)

Portage du [prototype Node.js](../02_Prototype_GestUsine) avec le framework **Django**.
Le prototype de référence du projet, décrit dans le rapport, reste la version Node.js ;
cette version montre la même conception réalisée avec une autre technologie.

## Ce qui est repris

| Élément | Où le trouver |
|---|---|
| Les 20 relations du MLD | [`usine/models.py`](usine/models.py), [`comptes/models.py`](comptes/models.py) |
| Les règles de gestion RG-P1 à RG-S4 | méthodes `clean()` / `save()` des modèles et [`usine/signals.py`](usine/signals.py) |
| Les cinq profils et leurs droits | [`comptes/roles.py`](comptes/roles.py) (un groupe Django par profil) |
| Le tableau de bord (KPI, production 14 jours, arrêts, MTTR…) | [`usine/tableau_de_bord.py`](usine/tableau_de_bord.py) |
| Le jeu de données de l'usine fictive | [`usine/management/commands/seed_demo.py`](usine/management/commands/seed_demo.py) |
| Les tests des règles de gestion | [`usine/tests.py`](usine/tests.py) |

Les écrans de saisie (lots, incidents, interventions, pièces, achats, nomenclature,
utilisateurs…) sont ceux de l'**administration Django**, adaptée au projet : listes filtrables,
pièces consommées saisies dans la fiche d'intervention, composants dans la fiche de pièce,
stock et prix en lecture seule (ils évoluent avec les lots, achats et consommations).

### Correspondance MLD → Django

- Les associations sans attribut (TRAVAILLER, EFFECTUER, FOURNIR) deviennent des `ManyToManyField`.
- Celles qui portent une donnée (COMPOSER, CONSOMMER, ACHETER) deviennent des modèles
  (`Nomenclature`, `Consommation`, `Achat`).
- UTILISATEUR hérite de l'utilisateur Django : LOGIN = `username`, MOTDEPASSE = `password`
  (haché), ACTIF = `is_active`, ROLE et MATRICULE sont ajoutés.
- Les tables gardent les noms du prototype Node.js (`lot_production`, `piece`, `achat`…).

## Lancer en local

Python 3.12 ou plus récent.

```bash
cd 05_Prototype_Django
python -m venv .venv
.venv\Scripts\activate          # Windows  (Linux/macOS : source .venv/bin/activate)
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Ouvrir ensuite http://localhost:8000.

| Identifiant | Profil |
|---|---|
| `admin` | Administrateur |
| `resp.prod` | Responsable de production |
| `resp.maint` | Responsable maintenance |
| `operateur` | Opérateur (lecture seule) |
| `magasinier` | Magasinier |

Mot de passe de tous les comptes : `gestusine2026`.

`seed_demo` efface toutes les données (comptes compris) avant de recharger l'usine fictive.

## Lancer les tests

```bash
python manage.py test
```

## Déployer

La procédure pour faire tourner cette version sur la même instance EC2 que la version
Node.js est dans le [README du dépôt](../README.md#ajouter-la-version-django-sur-la-même-instance).
Les réglages de production passent par des variables d'environnement : voir
[`.env.example`](.env.example).
