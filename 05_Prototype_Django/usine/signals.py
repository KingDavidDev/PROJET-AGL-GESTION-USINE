"""
Corrections de stock à la suppression.

On passe par le signal post_delete plutôt que par Model.delete() : il est aussi
émis pour les suppressions groupées de l'administration et pour les
suppressions en cascade (ex. supprimer une intervention rend ses pièces au stock).
Une erreur levée ici annule toute la suppression (transaction).
"""

from django.db.models.signals import post_delete
from django.dispatch import receiver

from . import regles
from .models import Achat, Consommation, LotProduction, Piece, Produit, aligner_prix


@receiver(post_delete, sender=LotProduction)
def lot_supprime(sender, instance, **kwargs):
    # RG-P3 : le stock du produit perd ce que le lot avait apporté
    regles.appliquer(Produit, regles.variations((instance.produit_id, instance.quantite_produite), None, +1))


@receiver(post_delete, sender=Achat)
def achat_supprime(sender, instance, **kwargs):
    # RG-S1 / RG-S3
    regles.appliquer(Piece, regles.variations((instance.piece_id, instance.quantite), None, +1))
    aligner_prix(instance.piece_id)


@receiver(post_delete, sender=Consommation)
def consommation_supprimee(sender, instance, **kwargs):
    # RG-M2 : les pièces non utilisées reviennent en stock
    regles.appliquer(Piece, regles.variations((instance.piece_id, instance.quantite), None, -1))
