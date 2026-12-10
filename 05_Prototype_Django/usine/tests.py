"""Tests des règles de gestion (mêmes cas que tests/regles-gestion.test.js côté Node.js)."""

import io
from datetime import date, timedelta

from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from comptes.models import Role, Utilisateur

from .models import (
    Achat, Atelier, Consommation, Equipe, Fournisseur, Intervention, LigneFabrication, LotProduction,
    Machine, Nomenclature, Operateur, Piece, Produit,
)


class Donnees(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.equipe = Equipe.objects.create(libelle="Équipe A")
        cls.autre_equipe = Equipe.objects.create(libelle="Équipe B")
        cls.op = Operateur.objects.create(matricule="M1", nom="KONÉ", prenom="Awa", date_entree=date(2020, 1, 1),
                                          equipe=cls.equipe)
        cls.op_b = Operateur.objects.create(matricule="M2", nom="YAO", prenom="Paul", date_entree=date(2021, 1, 1),
                                            equipe=cls.autre_equipe)
        atelier = Atelier.objects.create(libelle="Soufflage")
        cls.ligne = LigneFabrication.objects.create(libelle="Ligne 1", nb_operateurs_necessaires=2, atelier=atelier)
        cls.machine = Machine.objects.create(code="SOUF-01", designation="Souffleuse", ligne=cls.ligne)
        cls.produit = Produit.objects.create(reference="PET-150", designation="Bouteille", prix_vente_unitaire=45,
                                             quantite_stock=100)
        cls.piece = Piece.objects.create(reference="ROUL", libelle="Roulement", prix_unitaire_ht=4500,
                                         quantite_stock=10, seuil_alerte=3)
        cls.fournisseur = Fournisseur.objects.create(code_fournisseur="F1", raison_sociale="Fournisseur 1")

    def recharger(self, *objs):
        for o in objs:
            o.refresh_from_db()


class ProductionTests(Donnees):
    def test_rg_p3_un_lot_augmente_puis_corrige_le_stock_produit(self):
        lot = LotProduction.objects.create(date_production=date(2026, 12, 1), quantite_produite=50,
                                           ligne=self.ligne, produit=self.produit)
        self.recharger(self.produit)
        self.assertEqual(self.produit.quantite_stock, 150)

        lot.quantite_produite = 30
        lot.save()
        self.recharger(self.produit)
        self.assertEqual(self.produit.quantite_stock, 130)

        lot.delete()
        self.recharger(self.produit)
        self.assertEqual(self.produit.quantite_stock, 100)

    def test_numero_de_lot_genere(self):
        a = LotProduction.objects.create(date_production=date(2026, 12, 1), ligne=self.ligne, produit=self.produit)
        b = LotProduction.objects.create(date_production=date(2026, 12, 1), ligne=self.ligne, produit=self.produit)
        self.assertEqual((a.num_lot, b.num_lot), ("LOT-261201-01", "LOT-261201-02"))

    def test_correction_de_lot_refusee_si_le_stock_produit_deviendrait_negatif(self):
        lot = LotProduction.objects.create(quantite_produite=10, ligne=self.ligne, produit=self.produit)
        Produit.objects.filter(pk=self.produit.pk).update(quantite_stock=0)  # tout a été vendu
        lot.quantite_produite = 0
        with self.assertRaises(ValidationError):
            lot.full_clean()

    def test_rg_p4_responsable_membre_de_l_equipe(self):
        self.equipe.responsable = self.op_b
        with self.assertRaisesMessage(ValidationError, "membre de l'équipe"):
            self.equipe.full_clean()
        self.equipe.responsable = self.op
        self.equipe.full_clean()


class MaintenanceTests(Donnees):
    def nouvelle_intervention(self, **kw):
        kw.setdefault("date_heure_debut", timezone.now() - timedelta(hours=2))
        kw.setdefault("duree", 60)
        return Intervention.objects.create(machine=self.machine, **kw)

    def test_rg_m2_consommation_sort_du_stock_et_revient_a_la_suppression(self):
        i = self.nouvelle_intervention()
        Consommation.objects.create(intervention=i, piece=self.piece, quantite=4)
        self.recharger(self.piece)
        self.assertEqual(self.piece.quantite_stock, 6)

        i.delete()  # la cascade supprime la consommation : les pièces reviennent
        self.recharger(self.piece)
        self.assertEqual(self.piece.quantite_stock, 10)

    def test_rg_m2_stock_insuffisant_refuse(self):
        i = self.nouvelle_intervention()
        c = Consommation(intervention=i, piece=self.piece, quantite=11)
        with self.assertRaisesMessage(ValidationError, "Stock insuffisant"):
            c.full_clean()
        with self.assertRaises(ValidationError):
            c.save()
        self.recharger(self.piece)
        self.assertEqual(self.piece.quantite_stock, 10)

    def test_rg_m3_intervention_terminee(self):
        futur = Intervention(machine=self.machine, statut="TERMINEE", duree=30,
                             date_heure_debut=timezone.now() + timedelta(days=1))
        with self.assertRaises(ValidationError) as e:
            futur.full_clean(exclude=["operateurs"])
        self.assertIn("date_heure_debut", e.exception.message_dict)

        sans_duree = Intervention(machine=self.machine, statut="TERMINEE", duree=0)
        with self.assertRaises(ValidationError) as e:
            sans_duree.full_clean()
        self.assertIn("duree", e.exception.message_dict)

    def test_rg_m4_etat_machine_suit_l_intervention(self):
        i = self.nouvelle_intervention(statut="EN_COURS", duree=0)
        self.recharger(self.machine)
        self.assertEqual(self.machine.etat, Machine.Etat.EN_MAINTENANCE)

        i.statut, i.duree = "TERMINEE", 90
        i.save()
        self.recharger(self.machine)
        self.assertEqual(self.machine.etat, Machine.Etat.EN_SERVICE)


class StockTests(Donnees):
    def test_rg_s1_s2_s3_achat(self):
        Achat.objects.create(date_achat=date(2026, 11, 1), prix_achat=4000, quantite=5, piece=self.piece,
                             fournisseur=self.fournisseur)
        dernier = Achat.objects.create(date_achat=date(2026, 12, 1), prix_achat=5000, quantite=2, piece=self.piece,
                                       fournisseur=self.fournisseur)
        self.recharger(self.piece)
        self.assertEqual(self.piece.quantite_stock, 17)  # RG-S1
        self.assertIn(self.fournisseur, self.piece.fournisseurs.all())  # RG-S2
        self.assertEqual(self.piece.prix_unitaire_ht, 5000)  # RG-S3

        dernier.delete()
        self.recharger(self.piece)
        self.assertEqual(self.piece.quantite_stock, 15)
        self.assertEqual(self.piece.prix_unitaire_ht, 4000)

    def test_rg_s4_pas_de_cycle_dans_la_nomenclature(self):
        verin = Piece.objects.create(reference="VERIN", libelle="Vérin")
        kit = Piece.objects.create(reference="KIT", libelle="Kit")
        Nomenclature.objects.create(composee=verin, composant=self.piece, quantite=1)
        Nomenclature.objects.create(composee=kit, composant=verin, quantite=1)

        boucle = Nomenclature(composee=self.piece, composant=kit, quantite=1)  # ROUL -> KIT -> VERIN -> ROUL
        with self.assertRaisesMessage(ValidationError, "boucle"):
            boucle.full_clean()
        with self.assertRaises(ValidationError):
            Nomenclature(composee=kit, composant=kit, quantite=1).full_clean()


class SecuriteEtPagesTests(TestCase):
    def test_roles_et_groupes(self):
        u = Utilisateur.objects.create_user("mag", password="motdepasse-solide", role=Role.MAGASINIER)
        self.assertTrue(u.is_staff)
        self.assertFalse(u.is_superuser)
        self.assertEqual(list(u.groups.values_list("name", flat=True)), ["Magasinier"])
        self.assertTrue(u.has_perm("usine.add_achat"))
        self.assertFalse(u.has_perm("usine.add_lotproduction"))

        u.role = Role.OPERATEUR
        u.save()
        u = Utilisateur.objects.get(pk=u.pk)  # vide le cache des permissions
        self.assertEqual(list(u.groups.values_list("name", flat=True)), ["Opérateur"])
        self.assertTrue(u.has_perm("usine.view_achat"))
        self.assertFalse(u.has_perm("usine.add_achat"))

        admin = Utilisateur.objects.create_superuser("chef", password="motdepasse-solide")
        self.assertEqual(admin.role, Role.ADMIN)
        self.assertTrue(Group.objects.filter(name="Responsable maintenance").exists())

    def test_tableau_de_bord_et_admin_avec_donnees_de_demo(self):
        call_command("seed_demo", "--oui", stdout=io.StringIO())
        url = reverse("tableau_de_bord")
        self.assertRedirects(self.client.get(url), f"{reverse('login')}?next={url}")

        self.client.login(username="resp.maint", password="gestusine2026")
        r = self.client.get(url)
        self.assertEqual(r.status_code, 200)
        self.assertContains(r, "Tableau de bord")
        for page in ("admin:usine_intervention_changelist", "admin:usine_piece_changelist",
                     "admin:usine_intervention_add"):
            self.assertEqual(self.client.get(reverse(page)).status_code, 200, page)
        # le responsable maintenance ne gère pas les achats
        self.assertEqual(self.client.get(reverse("admin:usine_achat_changelist")).status_code, 403)
