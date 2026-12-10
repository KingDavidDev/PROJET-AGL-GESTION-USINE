"""
Outils communs aux règles de gestion qui modifient un stock.

Une écriture (lot, achat, consommation) remplace une ancienne valeur
(référence, quantité) par une nouvelle ; on en déduit la variation de stock
de chaque article, puis on la vérifie et on l'applique. La même fonction sert
dans clean() (message clair dans le formulaire) et dans save() (garantie).
"""

from collections import defaultdict

from django.core.exceptions import ValidationError
from django.db.models import F


def variations(avant, apres, sens):
    """avant / apres : (pk de l'article, quantité) ou None ; sens : +1 entrée, -1 sortie."""
    d = defaultdict(int)
    if avant:
        d[avant[0]] -= sens * avant[1]
    if apres:
        d[apres[0]] += sens * apres[1]
    return {pk: v for pk, v in d.items() if v}


def appliquer(modele, deltas, verifier_seulement=False):
    for pk, delta in sorted(deltas.items()):
        qs = modele.objects.filter(pk=pk)
        if not verifier_seulement:
            qs = qs.select_for_update()
        article = qs.first()
        if article is None:
            raise ValidationError(f"{modele._meta.verbose_name.capitalize()} {pk} introuvable")
        if article.quantite_stock + delta < 0:
            raise ValidationError(
                f"Stock insuffisant pour « {article} » : "
                f"{article.quantite_stock} disponible(s), {-delta} demandé(s)"
            )
        if not verifier_seulement:
            qs.update(quantite_stock=F("quantite_stock") + delta)
