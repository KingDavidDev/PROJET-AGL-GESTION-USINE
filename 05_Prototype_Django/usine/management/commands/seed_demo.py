"""
Jeu de données de démonstration (usine de fabrication d'emballages PET),
repris du prototype Node.js (src/db/seed.js). Les données sont fictives et les
dates sont calculées par rapport au jour du chargement.

    python manage.py seed_demo          -> efface et recharge toutes les données
"""

import random
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.admin.models import LogEntry
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.utils import timezone

from comptes.models import Role, Utilisateur
from usine.models import (
    Achat, Atelier, Consommation, Equipe, Fournisseur, Incident, Intervention, LigneFabrication,
    LotProduction, Machine, Nomenclature, Operateur, Piece, Produit, TypeIncident,
)

MOT_DE_PASSE_DEMO = "gestusine2026"

EQUIPES = [
    (1, "Équipe A - poste du matin (6h-14h)"),
    (2, "Équipe B - poste d'après-midi (14h-22h)"),
    (3, "Équipe C - poste de nuit (22h-6h)"),
    (4, "Équipe maintenance"),
]
OPERATEURS = [
    ("MAT-001", "KOUASSI", "Jean-Marc", "2014-02-03", 1), ("MAT-002", "KONÉ", "Aminata", "2016-09-12", 1),
    ("MAT-003", "YAO", "Kouadio Serge", "2013-05-20", 1), ("MAT-004", "TRAORÉ", "Mariam", "2021-01-11", 1),
    ("MAT-005", "BAMBA", "Ibrahim", "2015-03-02", 2), ("MAT-006", "N'GUESSAN", "Akissi Florence", "2012-10-01", 2),
    ("MAT-007", "DIABATÉ", "Moussa", "2019-06-17", 2), ("MAT-008", "COULIBALY", "Fatou", "2022-04-04", 2),
    ("MAT-009", "KONAN", "Hervé", "2017-11-06", 3), ("MAT-010", "AKA", "Esther", "2020-02-24", 3),
    ("MAT-011", "TANO", "Didier", "2018-08-13", 3), ("MAT-012", "KOUAMÉ", "Prisca", "2023-03-01", 3),
    ("MAT-013", "SORO", "Lacina", "2011-07-04", 4), ("MAT-014", "GNAGNE", "Rose-Marie", "2018-01-15", 4),
    ("MAT-015", "DOUMBIA", "Seydou", "2016-05-09", 4), ("MAT-016", "ASSI", "Brice", "2024-09-02", 4),
]
RESPONSABLES_EQUIPE = {1: "MAT-002", 2: "MAT-005", 3: "MAT-009", 4: "MAT-013"}
ATELIERS = [
    (1, "Atelier Soufflage PET", "MAT-001"),
    (2, "Atelier Injection plastique", "MAT-003"),
    (3, "Atelier Conditionnement et emballage", "MAT-006"),
]
# num, libellé, opérateurs nécessaires, atelier, produits fabriqués, (qté min, qté max) par lot
LIGNES = [
    (1, "Soufflage bouteilles 1,5 L", 4, 1, ["PET-150"], (8000, 14000)),
    (2, "Soufflage bouteilles 0,5 L", 3, 1, ["PET-050"], (6000, 10000)),
    (3, "Injection de préformes", 3, 2, ["PRF-28G"], (20000, 35000)),
    (4, "Injection de bouchons", 2, 2, ["BCH-28B", "BCH-28R"], (40000, 60000)),
    (5, "Étiquetage et fardelage", 4, 3, ["FARD-615"], (800, 1500)),
]
MACHINES = [
    ("SOUF-01", "Souffleuse rotative 8 moules", "Sidel", "2019-03-12", "EN_SERVICE", 1),
    ("FOUR-01", "Four de chauffe des préformes", "Sidel", "2019-03-12", "EN_SERVICE", 1),
    ("COMP-01", "Compresseur haute pression 40 bar", "Atlas Copco", "2018-11-05", "EN_SERVICE", 1),
    ("CONV-01", "Convoyeur à air bouteilles", "Gebo", "2019-04-01", "EN_SERVICE", 1),
    ("SOUF-02", "Souffleuse linéaire 4 moules", "SMI", "2021-06-21", "EN_SERVICE", 2),
    ("INJ-01", "Presse à injection 300 t", "Husky", "2017-09-18", "EN_SERVICE", 3),
    ("REFR-01", "Groupe froid (refroidisseur d'eau)", "Carrier", "2017-09-18", "EN_SERVICE", 3),
    ("BROY-01", "Broyeur de déchets plastiques", "Rapid", "2020-01-27", "EN_SERVICE", 3),
    ("INJ-02", "Presse à injection 150 t", "Engel", "2016-02-08", "EN_MAINTENANCE", 4),
    ("DOS-01", "Doseur de colorant", "Movacolor", "2022-05-16", "EN_SERVICE", 4),
    ("ETIQ-01", "Étiqueteuse rotative", "Krones", "2020-10-12", "EN_SERVICE", 5),
    ("FARD-01", "Fardeleuse sous film rétractable", "Smipack", "2020-10-12", "EN_PANNE", 5),
]
PRODUITS = [
    ("PET-150", "Bouteille PET 1,5 L transparente", 45, 186400),
    ("PET-050", "Bouteille PET 0,5 L transparente", 30, 92300),
    ("PRF-28G", "Préforme PET 28 g col PCO 1881", 22, 412000),
    ("BCH-28B", "Bouchon PEHD 28 mm bleu", 8, 655000),
    ("BCH-28R", "Bouchon PEHD 28 mm rouge", 8, 240000),
    ("FARD-615", "Fardeau 6 x 1,5 L filmé", 320, 3850),
]
# code, libellé, poids du tirage (%), (arrêt min, arrêt max), descriptions
TYPES_INCIDENT = [
    ("MEC", "Panne mécanique", 30, (30, 240), ["Blocage du convoyeur en sortie machine", "Casse courroie entraînement",
                                               "Moule mal verrouillé, arrêt sécurité"]),
    ("ELE", "Panne électrique", 20, (20, 180), ["Défaut variateur moteur principal", "Capteur de présence défaillant"]),
    ("ENE", "Coupure d'électricité (réseau)", 15, (15, 120), ["Coupure secteur, redémarrage de la ligne"]),
    ("MAT", "Défaut de matière première", 10, (20, 90), ["Granulés PET humides, défaut d'aspect"]),
    ("QUA", "Non-conformité qualité", 10, (10, 60), ["Bouteilles déformées au contrôle", "Étiquettes mal positionnées"]),
    ("APP", "Rupture d'approvisionnement", 8, (30, 300), ["Attente de préformes", "Rupture de film rétractable"]),
    ("HUM", "Absence ou erreur opérateur", 7, (10, 45), ["Mauvais réglage au changement de format"]),
]
PIECES = [
    ("ROUL-6205", "Roulement à billes 6205-2RS", 4500, 24, 10), ("ROUL-6305", "Roulement à billes 6305-2RS", 6800, 12, 6),
    ("COUR-A42", "Courroie trapézoïdale A42", 7500, 8, 4), ("COUR-SPZ", "Courroie SPZ 1250", 9800, 3, 4),
    ("JNT-OR30", "Joint torique NBR diamètre 30", 650, 120, 40), ("JNT-OR50", "Joint torique NBR diamètre 50", 900, 35, 40),
    ("RESS-12", "Ressort de compression 12 mm", 1200, 60, 20), ("RES-500", "Résistance chauffante 500 W", 28000, 6, 4),
    ("LAMP-IR", "Lampe infrarouge de four 2,5 kW", 45000, 4, 6), ("EV-24V", "Électrovanne 5/2 24 V DC", 52000, 5, 3),
    ("CAPT-M18", "Capteur inductif M18", 18500, 9, 4), ("CONT-24", "Contacteur 24 V 25 A", 21000, 7, 3),
    ("FUS-10A", "Fusible céramique 10 A", 350, 150, 50), ("FLT-AIR", "Cartouche filtre à air compresseur", 38000, 2, 3),
    ("HUILE-68", "Huile hydraulique ISO VG 68 (bidon 20 L)", 65000, 6, 2),
    ("BUSE-INJ", "Buse d'injection presse 300 t", 145000, 2, 1),
    ("VERIN-50", "Vérin pneumatique diamètre 50 course 100", 85000, 3, 2),
    ("KIT-TSO", "Kit de réparation tête de soufflage", 120000, 2, 2),
]
NOMENCLATURE = [
    ("VERIN-50", "JNT-OR30", 2), ("VERIN-50", "JNT-OR50", 1), ("VERIN-50", "RESS-12", 1),
    ("KIT-TSO", "VERIN-50", 1), ("KIT-TSO", "JNT-OR30", 4), ("KIT-TSO", "RESS-12", 2), ("KIT-TSO", "EV-24V", 1),
]
FOURNISSEURS = [
    ("F001", "Abidjan Industrie Services SARL", "Zone industrielle de Yopougon, Abidjan", "+225 27 23 46 12 80"),
    ("F002", "Technipièces Treichville", "Boulevard de Marseille, Treichville, Abidjan", "+225 27 21 24 56 31"),
    ("F003", "CI Roulements et Transmissions", "Zone portuaire de Vridi, Abidjan", "+225 27 21 27 88 40"),
    ("F004", "Électro-Pro Distribution", "Avenue Chardy, Plateau, Abidjan", "+225 27 20 31 77 09"),
    ("F005", "Hydrau-Lagune SA", "Zone industrielle de Koumassi, Abidjan", "+225 27 21 36 50 14"),
    ("F006", "Pneumatic Services CI", "Riviera 3, Cocody, Abidjan", "+225 07 07 45 32 18"),
]
SOURCES = {
    "ROUL-6205": ["F003", "F001"], "ROUL-6305": ["F003"], "COUR-A42": ["F003", "F002"], "COUR-SPZ": ["F003"],
    "JNT-OR30": ["F002", "F005"], "JNT-OR50": ["F002", "F005"], "RESS-12": ["F002"], "RES-500": ["F004", "F001"],
    "LAMP-IR": ["F001"], "EV-24V": ["F006", "F004"], "CAPT-M18": ["F004"], "CONT-24": ["F004"],
    "FUS-10A": ["F004", "F002"], "FLT-AIR": ["F001"], "HUILE-68": ["F005"], "BUSE-INJ": ["F001"],
    "VERIN-50": ["F006"], "KIT-TSO": ["F001", "F006"],
}
MODELES_INTERVENTION = [
    ("CONV-01", "CORRECTIVE", "Remplacement du roulement côté moteur du convoyeur et graissage", [("ROUL-6205", 2)]),
    ("FOUR-01", "CORRECTIVE", "Changement de deux lampes IR grillées, réglage du profil de chauffe", [("LAMP-IR", 2)]),
    ("INJ-01", "CORRECTIVE", "Fuite d'huile sur le vérin de fermeture : remplacement des joints",
     [("JNT-OR50", 2), ("JNT-OR30", 4)]),
    ("COMP-01", "PREVENTIVE", "Entretien 2000 h : remplacement cartouche filtre, contrôle des purges", [("FLT-AIR", 1)]),
    ("SOUF-01", "CORRECTIVE", "Électrovanne de soufflage défectueuse remplacée, essais OK", [("EV-24V", 1)]),
    ("SOUF-02", "PREVENTIVE", "Contrôle des moules, nettoyage et lubrification des axes", []),
    ("ETIQ-01", "CORRECTIVE", "Capteur de présence bouteille HS, remplacé et réglé", [("CAPT-M18", 1)]),
    ("INJ-02", "PREVENTIVE", "Vidange partielle huile hydraulique et remplacement des filtres", [("HUILE-68", 1)]),
    ("FARD-01", "CORRECTIVE", "Contacteur du tunnel de rétraction remplacé", [("CONT-24", 1), ("FUS-10A", 3)]),
    ("REFR-01", "PREVENTIVE", "Nettoyage du condenseur et contrôle de la charge en fluide", []),
    ("BROY-01", "CORRECTIVE", "Courroie d'entraînement cassée, remplacement", [("COUR-A42", 1)]),
    ("SOUF-01", "PREVENTIVE", "Remplacement préventif des résistances de chauffe moules", [("RES-500", 2)]),
    ("SOUF-01", "CORRECTIVE", "Révision de la tête de soufflage n°3 avec kit de réparation", [("KIT-TSO", 1)]),
]
UTILISATEURS = [
    ("admin", "Administrateur", "système", Role.ADMIN, None),
    ("resp.prod", "Jean-Marc", "KOUASSI", Role.RESP_PROD, "MAT-001"),
    ("resp.maint", "Lacina", "SORO", Role.RESP_MAINT, "MAT-013"),
    ("operateur", "Mariam", "TRAORÉ", Role.OPERATEUR, "MAT-004"),
    ("magasinier", "Paul", "ESSOH", Role.MAGASINIER, None),
]


def a_heure(jour, h, m=0):
    return timezone.make_aware(datetime.combine(jour, time(h, m)))


class Command(BaseCommand):
    help = "Efface la base et charge le jeu de données de démonstration."

    def add_arguments(self, parser):
        parser.add_argument("--oui", action="store_true", help="ne pas demander de confirmation")

    def handle(self, *args, oui=False, **options):
        if not oui and LotProduction.objects.exists():
            reponse = input("Toutes les données actuelles vont être effacées. Continuer ? [o/N] ")
            if reponse.strip().lower() not in ("o", "oui"):
                raise CommandError("Annulé.")
        with transaction.atomic():
            self.vider()
            stats = self.charger(random.Random(2026))
        self.stdout.write(self.style.SUCCESS(
            f"Données de démonstration chargées : {stats['lots']} lots, {stats['interventions']} interventions, "
            f"{stats['achats']} achats."
        ))
        self.stdout.write(f"Comptes : {', '.join(u[0] for u in UTILISATEURS)} - mot de passe : {MOT_DE_PASSE_DEMO}")

    def vider(self):
        # DELETE en SQL direct : on ne veut pas déclencher les corrections de stock des signaux
        modeles = [
            LogEntry, Utilisateur.groups.through, Utilisateur.user_permissions.through, Utilisateur,
            Consommation, Intervention.operateurs.through, Intervention, Achat, Piece.fournisseurs.through,
            Nomenclature, Incident, TypeIncident, LotProduction.operateurs.through, LotProduction,
            Machine, LigneFabrication, Atelier, Piece, Fournisseur, Produit,
        ]
        with connection.cursor() as c:
            for m in modeles:
                c.execute(f'DELETE FROM "{m._meta.db_table}"')
        Equipe.objects.update(responsable=None)
        Operateur.objects.all().delete()
        Equipe.objects.all().delete()

    def charger(self, rnd):
        aujourdhui = timezone.localdate()

        # -------------------------------------------------- organisation
        Equipe.objects.bulk_create(Equipe(num_equipe=n, libelle=l) for n, l in EQUIPES)
        Operateur.objects.bulk_create(
            Operateur(matricule=m, nom=n, prenom=p, date_entree=d, equipe_id=e) for m, n, p, d, e in OPERATEURS
        )
        for eq, mat in RESPONSABLES_EQUIPE.items():
            Equipe.objects.filter(pk=eq).update(responsable_id=mat)
        membres = {eq: [o[0] for o in OPERATEURS if o[4] == eq] for eq, _ in EQUIPES}

        Atelier.objects.bulk_create(Atelier(num_atelier=n, libelle=l, responsable_id=r) for n, l, r in ATELIERS)
        LigneFabrication.objects.bulk_create(
            LigneFabrication(num_ligne=n, libelle=l, nb_operateurs_necessaires=nb, atelier_id=a)
            for n, l, nb, a, _, _ in LIGNES
        )
        Machine.objects.bulk_create(
            Machine(code=c, designation=d, marque=m, date_mise_service=ds, etat=e, ligne_id=li)
            for c, d, m, ds, e, li in MACHINES
        )
        machines = dict(Machine.objects.values_list("code", "pk"))

        # ---------------------------------------- production et incidents
        Produit.objects.bulk_create(
            Produit(reference=r, designation=d, prix_vente_unitaire=p, quantite_stock=q) for r, d, p, q in PRODUITS
        )
        TypeIncident.objects.bulk_create(TypeIncident(code_type=c, libelle=l) for c, l, *_ in TYPES_INCIDENT)

        def tirer_type():
            r = rnd.random() * 100
            for t in TYPES_INCIDENT:
                r -= t[2]
                if r <= 0:
                    return t
            return TYPES_INCIDENT[0]

        # bulk_create n'appelle pas save() : le stock des produits reste celui du jeu de données
        lots, participations, incidents = [], [], []
        for j in range(45, -1, -1):
            jour = aujourdhui - timedelta(days=j)
            if jour.weekday() == 6:  # pas de production le dimanche
                continue
            for num_ligne, _, nb_ops, _, produits, (qmin, qmax) in LIGNES:
                if rnd.random() > 0.82:
                    continue
                num_lot = f"LOT-{jour:%y%m%d}-{num_ligne:02d}"
                quantite = round(rnd.randint(qmin, qmax) / 50) * 50
                lots.append(LotProduction(num_lot=num_lot, date_production=jour, quantite_produite=quantite,
                                          ligne_id=num_ligne, produit_id=rnd.choice(produits)))
                equipe = rnd.randint(1, 3)
                for mat in rnd.sample(membres[equipe], min(nb_ops, 4)):
                    participations.append(LotProduction.operateurs.through(lotproduction_id=num_lot, operateur_id=mat))
                if rnd.random() < 0.18:
                    code, _, _, (amin, amax), descriptions = tirer_type()
                    incidents.append(Incident(
                        date_incident=a_heure(jour, rnd.randint(6, 21), rnd.randint(0, 59)),
                        temps_arret=rnd.randint(amin, amax), description=rnd.choice(descriptions),
                        lot_id=num_lot, type_id=code,
                    ))
        LotProduction.objects.bulk_create(lots)
        LotProduction.operateurs.through.objects.bulk_create(participations)
        Incident.objects.bulk_create(incidents)

        # ------------------------------------------------ pièces et achats
        Piece.objects.bulk_create(
            Piece(reference=r, libelle=l, prix_unitaire_ht=p, quantite_stock=q, seuil_alerte=s) for r, l, p, q, s in PIECES
        )
        Nomenclature.objects.bulk_create(Nomenclature(composee_id=a, composant_id=b, quantite=q) for a, b, q in NOMENCLATURE)
        Fournisseur.objects.bulk_create(
            Fournisseur(code_fournisseur=c, raison_sociale=r, adresse=a, telephone=t) for c, r, a, t in FOURNISSEURS
        )
        Piece.fournisseurs.through.objects.bulk_create(
            Piece.fournisseurs.through(piece_id=ref, fournisseur_id=f) for ref, fs in SOURCES.items() for f in fs
        )
        achats = []
        for ref, _, prix, _, seuil in PIECES:
            for _ in range(rnd.randint(2, 4)):
                prix_achat = round(prix * (1 + rnd.random() * 0.16 - 0.1) / 50) * 50
                achats.append(Achat(
                    date_achat=aujourdhui - timedelta(days=rnd.randint(5, 240)), prix_achat=Decimal(prix_achat),
                    quantite=max(1, seuil * rnd.randint(1, 3)), piece_id=ref, fournisseur_id=rnd.choice(SOURCES[ref]),
                ))
        achats.sort(key=lambda a: a.date_achat)
        Achat.objects.bulk_create(achats)
        # RG-S3 : le prix de la pièce correspond au dernier prix d'achat
        for a in achats:
            Piece.objects.filter(pk=a.piece_id).update(prix_unitaire_ht=a.prix_achat)

        # --------------------------------------------------- interventions
        maint = membres[4]
        nb_interventions = 0

        def creer_intervention(debut, duree, type_m, statut, desc, code, operateurs, conso=()):
            nonlocal nb_interventions
            nb_interventions += 1
            # bulk_create : ni changement d'état machine (RG-M4) ni sortie de stock (RG-M2)
            (i,) = Intervention.objects.bulk_create([Intervention(
                date_heure_debut=debut, duree=duree, type_maintenance=type_m, statut=statut,
                description=desc, machine_id=machines[code],
            )])
            if i.pk is None:  # base qui ne renvoie pas l'identifiant
                i = Intervention.objects.latest("num_intervention")
            i.operateurs.set(operateurs)
            Consommation.objects.bulk_create(Consommation(intervention=i, piece_id=r, quantite=q) for r, q in conso)

        for k in range(24):
            code, type_m, desc, conso = MODELES_INTERVENTION[k % len(MODELES_INTERVENTION)]
            jour = aujourdhui - timedelta(days=rnd.randint(2, 60))
            creer_intervention(a_heure(jour, rnd.randint(7, 18), rnd.choice([0, 15, 30, 45])), rnd.randint(30, 240),
                               type_m, "TERMINEE", desc, code, rnd.sample(maint, rnd.randint(1, 2)), conso)
        creer_intervention(a_heure(aujourdhui, 8, 30), 0, "CORRECTIVE", "EN_COURS",
                           "Défaut de pression hydraulique, recherche de panne en cours", "INJ-02", ["MAT-013", "MAT-015"])
        for dj, code, desc in [
            (3, "COMP-01", "Entretien préventif 4000 h du compresseur"),
            (5, "FARD-01", "Remplacement de la résistance du tunnel de rétraction (pièce commandée)"),
            (9, "SOUF-01", "Maintenance préventive trimestrielle de la souffleuse"),
        ]:
            creer_intervention(a_heure(aujourdhui + timedelta(days=dj), 7), 0, "PREVENTIVE", "PLANIFIEE", desc, code,
                               [rnd.choice(maint)])

        # ----------------------------------------------------- utilisateurs
        for login, prenom, nom, role, matricule in UTILISATEURS:
            u = Utilisateur(username=login, first_name=prenom, last_name=nom, role=role, operateur_id=matricule)
            u.set_password(MOT_DE_PASSE_DEMO)
            u.save()

        return {"lots": len(lots), "interventions": nb_interventions, "achats": len(achats)}
