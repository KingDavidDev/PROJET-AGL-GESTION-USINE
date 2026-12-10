"""
Modèles de GestUsine, obtenus à partir du MLD (01_Analyse_Conception/MLD_GestUsine.txt).

Les noms de tables reprennent ceux du prototype Node.js (src/db/schema.sql).
Les associations sans attribut (TRAVAILLER, EFFECTUER, FOURNIR) deviennent des
ManyToManyField ; celles qui portent une donnée (COMPOSER, CONSOMMER, ACHETER)
deviennent des modèles à part entière.

Règles de gestion (mêmes numéros que dans le rapport et la version Node.js) :
  RG-P1  un lot concerne une seule ligne et un seul produit (clés étrangères)
  RG-P2  un lot est réalisé par au moins un ouvrier (champ obligatoire)
  RG-P3  un lot augmente le stock du produit fabriqué
  RG-P4  le responsable d'une équipe doit être membre de cette équipe
  RG-M1  une intervention porte sur une machine et au moins un opérateur
  RG-M2  les pièces consommées sortent du stock ; refus si stock insuffisant
  RG-M3  une intervention terminée ne commence pas dans le futur et a une durée > 0
  RG-M4  l'état de la machine suit l'intervention
  RG-S1  un achat augmente le stock de la pièce
  RG-S2  le fournisseur d'un achat devient fournisseur de la pièce
  RG-S3  le prix unitaire HT de la pièce suit le dernier prix d'achat
  RG-S4  pas de cycle dans la nomenclature
"""

import re

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models, transaction
from django.utils import timezone

from . import regles

# ---------------------------------------------------------------- organisation


class Equipe(models.Model):
    num_equipe = models.AutoField(primary_key=True)
    libelle = models.CharField("libellé", max_length=100)
    responsable = models.ForeignKey(
        "Operateur",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="equipes_dirigees",
        db_column="matricule_responsable",
    )

    class Meta:
        db_table = "equipe"
        verbose_name = "équipe"
        ordering = ["num_equipe"]

    def __str__(self):
        return self.libelle

    def clean(self):
        # RG-P4
        if self.responsable_id:
            if self._state.adding:
                raise ValidationError({"responsable": "Créez d'abord l'équipe et affectez-lui des opérateurs"})
            if self.responsable.equipe_id != self.pk:
                raise ValidationError({"responsable": "Le responsable doit être membre de l'équipe"})


class Operateur(models.Model):
    matricule = models.CharField(max_length=20, primary_key=True)
    nom = models.CharField(max_length=60)
    prenom = models.CharField("prénom", max_length=60)
    date_entree = models.DateField("date d'entrée")
    equipe = models.ForeignKey(Equipe, on_delete=models.PROTECT, related_name="membres", db_column="num_equipe")

    class Meta:
        db_table = "operateur"
        verbose_name = "opérateur"
        ordering = ["nom", "prenom"]

    def __str__(self):
        return f"{self.nom} {self.prenom} ({self.matricule})"


class Atelier(models.Model):
    num_atelier = models.AutoField(primary_key=True)
    libelle = models.CharField("libellé", max_length=100)
    # un atelier a un seul responsable, un opérateur ne dirige qu'un atelier
    responsable = models.OneToOneField(
        Operateur,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="atelier_dirige",
        db_column="matricule_responsable",
    )

    class Meta:
        db_table = "atelier"
        ordering = ["num_atelier"]

    def __str__(self):
        return self.libelle


class LigneFabrication(models.Model):
    num_ligne = models.AutoField(primary_key=True)
    libelle = models.CharField("libellé", max_length=100)
    nb_operateurs_necessaires = models.PositiveIntegerField(
        "opérateurs nécessaires", validators=[MinValueValidator(1)]
    )
    atelier = models.ForeignKey(Atelier, on_delete=models.PROTECT, related_name="lignes", db_column="num_atelier")

    class Meta:
        db_table = "ligne_fabrication"
        verbose_name = "ligne de fabrication"
        verbose_name_plural = "lignes de fabrication"
        ordering = ["num_ligne"]
        constraints = [
            models.CheckConstraint(condition=models.Q(nb_operateurs_necessaires__gt=0), name="ligne_nb_operateurs_gt_0")
        ]

    def __str__(self):
        return self.libelle


class Machine(models.Model):
    class Etat(models.TextChoices):
        EN_SERVICE = "EN_SERVICE", "En service"
        EN_PANNE = "EN_PANNE", "En panne"
        EN_MAINTENANCE = "EN_MAINTENANCE", "En maintenance"
        HORS_SERVICE = "HORS_SERVICE", "Hors service"

    num_machine = models.AutoField(primary_key=True)
    code = models.CharField(max_length=20, unique=True)
    designation = models.CharField("désignation", max_length=120)
    marque = models.CharField(max_length=60, blank=True)
    date_mise_service = models.DateField("mise en service", null=True, blank=True)
    etat = models.CharField("état", max_length=20, choices=Etat.choices, default=Etat.EN_SERVICE)
    ligne = models.ForeignKey(LigneFabrication, on_delete=models.PROTECT, related_name="machines", db_column="num_ligne")

    class Meta:
        db_table = "machine"
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} - {self.designation}"


# ------------------------------------------------------------------ production


class Produit(models.Model):
    reference = models.CharField("référence", max_length=20, primary_key=True)
    designation = models.CharField("désignation", max_length=120)
    prix_vente_unitaire = models.DecimalField("prix de vente unitaire", max_digits=12, decimal_places=2,
                                              validators=[MinValueValidator(0)])
    quantite_stock = models.PositiveIntegerField("quantité en stock", default=0)

    class Meta:
        db_table = "produit"
        ordering = ["reference"]

    def __str__(self):
        return f"{self.designation} ({self.reference})"


def generer_numero_lot(date_production):
    prefixe = f"LOT-{date_production:%y%m%d}-"
    dernier = (
        LotProduction.objects.filter(num_lot__startswith=prefixe).order_by("-num_lot").values_list("num_lot", flat=True).first()
    )
    suivant = int(dernier[len(prefixe):]) + 1 if dernier else 1
    return f"{prefixe}{suivant:02d}"


class LotProduction(models.Model):
    num_lot = models.CharField(
        "numéro de lot", max_length=30, primary_key=True, blank=True,
        help_text="Laissez vide pour le générer (LOT-AAMMJJ-NN)",
    )
    date_production = models.DateField("date de production", default=timezone.localdate)
    quantite_produite = models.PositiveIntegerField("quantité produite", default=0)
    observation = models.TextField(blank=True)
    ligne = models.ForeignKey(LigneFabrication, on_delete=models.PROTECT, related_name="lots", db_column="num_ligne")
    produit = models.ForeignKey(Produit, on_delete=models.PROTECT, related_name="lots", db_column="reference_produit")
    # association TRAVAILLER ; RG-P2 : champ obligatoire dans les formulaires
    operateurs = models.ManyToManyField(Operateur, related_name="lots", db_table="participation_lot",
                                        verbose_name="ouvriers")

    class Meta:
        db_table = "lot_production"
        verbose_name = "lot de production"
        verbose_name_plural = "lots de production"
        ordering = ["-date_production", "-num_lot"]
        indexes = [models.Index(fields=["date_production"], name="idx_lot_date")]

    def __str__(self):
        return self.num_lot

    def _ancien(self):
        if self._state.adding:
            return None
        return LotProduction.objects.filter(pk=self.pk).values_list("produit_id", "quantite_produite").first()

    def _variations(self):
        return regles.variations(self._ancien(), (self.produit_id, self.quantite_produite), sens=+1)

    def clean(self):
        if self.num_lot and not re.fullmatch(r"[A-Za-z0-9-]+", self.num_lot):
            raise ValidationError({"num_lot": "Lettres, chiffres et tirets uniquement"})
        if self.produit_id:
            regles.appliquer(Produit, self._variations(), verifier_seulement=True)

    def save(self, *args, **kwargs):
        with transaction.atomic():
            if not self.num_lot:
                self.num_lot = generer_numero_lot(self.date_production)
            regles.appliquer(Produit, self._variations())  # RG-P3
            super().save(*args, **kwargs)


class TypeIncident(models.Model):
    code_type = models.CharField("code", max_length=10, primary_key=True)
    libelle = models.CharField("libellé", max_length=100)

    class Meta:
        db_table = "type_incident"
        verbose_name = "type d'incident"
        verbose_name_plural = "types d'incident"
        ordering = ["code_type"]

    def __str__(self):
        return self.libelle


class Incident(models.Model):
    num_incident = models.AutoField(primary_key=True)
    date_incident = models.DateTimeField("date et heure", default=timezone.now)
    temps_arret = models.PositiveIntegerField("temps d'arrêt (min)")
    description = models.TextField(blank=True)
    lot = models.ForeignKey(LotProduction, on_delete=models.CASCADE, related_name="incidents", db_column="num_lot")
    type = models.ForeignKey(TypeIncident, on_delete=models.PROTECT, related_name="incidents", db_column="code_type")

    class Meta:
        db_table = "incident"
        ordering = ["-date_incident"]
        indexes = [models.Index(fields=["lot"], name="idx_incident_lot")]

    def __str__(self):
        return f"Incident n°{self.num_incident} ({self.type})"


# ------------------------------------------------------- maintenance et stock


class Fournisseur(models.Model):
    code_fournisseur = models.CharField("code", max_length=10, primary_key=True)
    raison_sociale = models.CharField(max_length=120)
    adresse = models.CharField(max_length=200, blank=True)
    telephone = models.CharField("téléphone", max_length=30, blank=True)

    class Meta:
        db_table = "fournisseur"
        ordering = ["raison_sociale"]

    def __str__(self):
        return self.raison_sociale


class Piece(models.Model):
    reference = models.CharField("référence", max_length=20, primary_key=True)
    libelle = models.CharField("libellé", max_length=120)
    prix_unitaire_ht = models.DecimalField("prix unitaire HT", max_digits=12, decimal_places=2, default=0,
                                           validators=[MinValueValidator(0)])
    quantite_stock = models.PositiveIntegerField("quantité en stock", default=0)
    seuil_alerte = models.PositiveIntegerField("seuil d'alerte", default=5)
    # association FOURNIR
    fournisseurs = models.ManyToManyField(Fournisseur, related_name="pieces", db_table="piece_fournisseur", blank=True)

    class Meta:
        db_table = "piece"
        verbose_name = "pièce"
        ordering = ["reference"]

    def __str__(self):
        return f"{self.libelle} ({self.reference})"

    @property
    def sous_seuil(self):
        return self.quantite_stock <= self.seuil_alerte


class Nomenclature(models.Model):
    """COMPOSER : une pièce entre (en n exemplaires) dans la composition d'une autre."""

    composee = models.ForeignKey(Piece, on_delete=models.CASCADE, related_name="composants",
                                 db_column="ref_composee", verbose_name="pièce composée")
    composant = models.ForeignKey(Piece, on_delete=models.CASCADE, related_name="utilisee_dans",
                                  db_column="ref_composant", verbose_name="pièce composant")
    quantite = models.PositiveIntegerField("quantité", validators=[MinValueValidator(1)])

    class Meta:
        db_table = "nomenclature"
        constraints = [
            models.UniqueConstraint(fields=["composee", "composant"], name="nomenclature_unique"),
            models.CheckConstraint(condition=~models.Q(composee=models.F("composant")), name="nomenclature_pas_soi_meme"),
            models.CheckConstraint(condition=models.Q(quantite__gt=0), name="nomenclature_quantite_gt_0"),
        ]

    def __str__(self):
        return f"{self.quantite} x {self.composant_id} dans {self.composee_id}"

    def clean(self):
        # RG-S4 : la pièce composée ne doit pas figurer parmi les descendants du composant
        if not (self.composee_id and self.composant_id):
            return
        if self.composee_id == self.composant_id:
            raise ValidationError("Une pièce ne peut pas entrer dans sa propre composition")
        a_visiter, vus = [self.composant_id], set()
        while a_visiter:
            ref = a_visiter.pop()
            if ref == self.composee_id:
                raise ValidationError("Ajout refusé : cela créerait une boucle dans la nomenclature")
            if ref in vus:
                continue
            vus.add(ref)
            a_visiter.extend(
                Nomenclature.objects.filter(composee_id=ref).exclude(pk=self.pk).values_list("composant_id", flat=True)
            )


def aligner_prix(ref_piece):
    """RG-S3 : le prix unitaire HT suit le dernier prix d'achat."""
    dernier = Achat.objects.filter(piece_id=ref_piece).order_by("-date_achat", "-num_achat").first()
    if dernier:
        Piece.objects.filter(pk=ref_piece).update(prix_unitaire_ht=dernier.prix_achat)


class Achat(models.Model):
    """ACHETER : historique des prix et dates d'achat."""

    num_achat = models.AutoField(primary_key=True)
    date_achat = models.DateField("date d'achat", default=timezone.localdate)
    prix_achat = models.DecimalField("prix d'achat unitaire", max_digits=12, decimal_places=2,
                                     validators=[MinValueValidator(0)])
    quantite = models.PositiveIntegerField("quantité", validators=[MinValueValidator(1)])
    piece = models.ForeignKey(Piece, on_delete=models.PROTECT, related_name="achats", db_column="ref_piece")
    fournisseur = models.ForeignKey(Fournisseur, on_delete=models.PROTECT, related_name="achats",
                                    db_column="code_fournisseur")

    class Meta:
        db_table = "achat"
        ordering = ["-date_achat", "-num_achat"]
        indexes = [models.Index(fields=["piece"], name="idx_achat_piece")]

    def __str__(self):
        return f"Achat n°{self.num_achat} - {self.piece_id}"

    def _ancien(self):
        if self._state.adding:
            return None
        return Achat.objects.filter(pk=self.pk).values_list("piece_id", "quantite").first()

    def clean(self):
        if self.piece_id and self.quantite:
            regles.appliquer(Piece, regles.variations(self._ancien(), (self.piece_id, self.quantite), +1),
                             verifier_seulement=True)

    def save(self, *args, **kwargs):
        with transaction.atomic():
            ancien = self._ancien()
            regles.appliquer(Piece, regles.variations(ancien, (self.piece_id, self.quantite), +1))  # RG-S1
            super().save(*args, **kwargs)
            self.piece.fournisseurs.add(self.fournisseur_id)  # RG-S2
            aligner_prix(self.piece_id)
            if ancien and ancien[0] != self.piece_id:
                aligner_prix(ancien[0])


class Intervention(models.Model):
    class Type(models.TextChoices):
        PREVENTIVE = "PREVENTIVE", "Préventive"
        CORRECTIVE = "CORRECTIVE", "Corrective"

    class Statut(models.TextChoices):
        PLANIFIEE = "PLANIFIEE", "Planifiée"
        EN_COURS = "EN_COURS", "En cours"
        TERMINEE = "TERMINEE", "Terminée"

    num_intervention = models.AutoField(primary_key=True)
    date_heure_debut = models.DateTimeField("début", default=timezone.now)
    duree = models.PositiveIntegerField("durée (min)", default=0)
    type_maintenance = models.CharField("type", max_length=20, choices=Type.choices, default=Type.CORRECTIVE)
    statut = models.CharField(max_length=20, choices=Statut.choices, default=Statut.TERMINEE)
    description = models.TextField(blank=True)
    machine = models.ForeignKey(Machine, on_delete=models.PROTECT, related_name="interventions", db_column="num_machine")
    # association EFFECTUER ; RG-M1 : au moins un opérateur
    operateurs = models.ManyToManyField(Operateur, related_name="interventions", db_table="intervention_operateur")
    pieces = models.ManyToManyField(Piece, through="Consommation", related_name="interventions")

    class Meta:
        db_table = "intervention"
        ordering = ["-date_heure_debut"]
        indexes = [models.Index(fields=["machine"], name="idx_interv_mach")]

    def __str__(self):
        return f"Intervention n°{self.num_intervention} sur {self.machine.code}"

    def clean(self):
        # RG-M3
        if self.statut == self.Statut.TERMINEE:
            erreurs = {}
            if self.date_heure_debut and self.date_heure_debut > timezone.now():
                erreurs["date_heure_debut"] = "Une intervention terminée ne peut pas commencer dans le futur"
            if not self.duree:
                erreurs["duree"] = "Indiquez la durée réelle de l'intervention"
            if erreurs:
                raise ValidationError(erreurs)

    def save(self, *args, **kwargs):
        with transaction.atomic():
            super().save(*args, **kwargs)
            self.synchroniser_etat_machine()

    def synchroniser_etat_machine(self):
        """RG-M4 : En cours -> machine en maintenance ; Terminée -> machine remise en service."""
        machine = Machine.objects.select_for_update().get(pk=self.machine_id)
        if machine.etat == Machine.Etat.HORS_SERVICE:
            return
        if self.statut == self.Statut.EN_COURS:
            machine.etat = Machine.Etat.EN_MAINTENANCE
        elif self.statut == self.Statut.TERMINEE and machine.etat in (Machine.Etat.EN_MAINTENANCE, Machine.Etat.EN_PANNE):
            autre_en_cours = machine.interventions.filter(statut=self.Statut.EN_COURS).exclude(pk=self.pk).exists()
            if autre_en_cours:
                return
            machine.etat = Machine.Etat.EN_SERVICE
        else:
            return
        machine.save(update_fields=["etat"])


class Consommation(models.Model):
    """CONSOMMER : pièces utilisées pendant une intervention."""

    intervention = models.ForeignKey(Intervention, on_delete=models.CASCADE, related_name="consommations",
                                     db_column="num_intervention")
    piece = models.ForeignKey(Piece, on_delete=models.PROTECT, related_name="consommations",
                              db_column="ref_piece", verbose_name="pièce")
    quantite = models.PositiveIntegerField("quantité", validators=[MinValueValidator(1)])

    class Meta:
        db_table = "consommation"
        constraints = [
            models.UniqueConstraint(fields=["intervention", "piece"], name="consommation_unique"),
            models.CheckConstraint(condition=models.Q(quantite__gt=0), name="consommation_quantite_gt_0"),
        ]

    def __str__(self):
        return f"{self.quantite} x {self.piece_id}"

    def _ancien(self):
        if self._state.adding:
            return None
        return Consommation.objects.filter(pk=self.pk).values_list("piece_id", "quantite").first()

    def clean(self):
        if self.piece_id and self.quantite:
            regles.appliquer(Piece, regles.variations(self._ancien(), (self.piece_id, self.quantite), -1),
                             verifier_seulement=True)

    def save(self, *args, **kwargs):
        with transaction.atomic():
            regles.appliquer(Piece, regles.variations(self._ancien(), (self.piece_id, self.quantite), -1))  # RG-M2
            super().save(*args, **kwargs)
