"""Indicateurs du tableau de bord (mêmes calculs que dashboardService.js)."""

from datetime import timedelta

from django.db.models import Avg, Count, F, Q, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from .models import Incident, Intervention, LigneFabrication, LotProduction, Machine, Piece, TypeIncident


def indicateurs(jours=30):
    aujourdhui = timezone.localdate()
    debut = aujourdhui - timedelta(days=jours - 1)

    lots = LotProduction.objects.filter(date_production__gte=debut)
    incidents = Incident.objects.filter(date_incident__date__gte=debut)
    prod = lots.aggregate(nb=Count("pk"), quantite=Coalesce(Sum("quantite_produite"), 0))
    inc = incidents.aggregate(nb=Count("pk"), arret=Coalesce(Sum("temps_arret"), 0))
    interv = Intervention.objects.aggregate(
        en_cours=Count("pk", filter=Q(statut="EN_COURS")),
        planifiees=Count("pk", filter=Q(statut="PLANIFIEE")),
        terminees=Count("pk", filter=Q(statut="TERMINEE", date_heure_debut__date__gte=debut)),
    )
    # MTTR simplifié : durée moyenne des interventions correctives terminées
    mttr = Intervention.objects.filter(
        statut="TERMINEE", type_maintenance="CORRECTIVE", date_heure_debut__date__gte=debut
    ).aggregate(m=Avg("duree"))["m"]

    # production des 14 derniers jours, jours sans production inclus
    d14 = aujourdhui - timedelta(days=13)
    par_jour = dict(
        LotProduction.objects.filter(date_production__gte=d14)
        .values("date_production").annotate(q=Sum("quantite_produite")).values_list("date_production", "q")
    )
    production_par_jour = [
        {"jour": d14 + timedelta(days=i), "quantite": par_jour.get(d14 + timedelta(days=i), 0)} for i in range(14)
    ]
    maxi = max((j["quantite"] for j in production_par_jour), default=0) or 1
    for j in production_par_jour:
        j["pourcent"] = round(100 * j["quantite"] / maxi)

    return {
        "periode": {"debut": debut, "fin": aujourdhui, "jours": jours},
        "kpi": {
            "nb_lots": prod["nb"],
            "quantite_produite": prod["quantite"],
            "nb_incidents": inc["nb"],
            "temps_arret": inc["arret"],
            "interventions_en_cours": interv["en_cours"],
            "interventions_planifiees": interv["planifiees"],
            "interventions_terminees": interv["terminees"],
            "pieces_sous_seuil": Piece.objects.filter(quantite_stock__lte=F("seuil_alerte")).count(),
            "mttr": round(mttr or 0),
        },
        "machines": [
            {"etat": Machine.Etat(r["etat"]).label, "code": r["etat"], "n": r["n"]}
            for r in Machine.objects.values("etat").annotate(n=Count("pk")).order_by("-n")
        ],
        "production_par_jour": production_par_jour,
        "arrets_par_type": TypeIncident.objects.annotate(
            nb=Count("incidents", filter=Q(incidents__date_incident__date__gte=debut)),
            minutes=Coalesce(Sum("incidents__temps_arret", filter=Q(incidents__date_incident__date__gte=debut)), 0),
        ).order_by("-minutes"),
        "production_par_ligne": LigneFabrication.objects.annotate(
            quantite=Coalesce(Sum("lots__quantite_produite", filter=Q(lots__date_production__gte=debut)), 0)
        ).order_by("num_ligne"),
        "derniers_incidents": Incident.objects.select_related("type", "lot__ligne")[:6],
        "alertes_stock": Piece.objects.filter(quantite_stock__lte=F("seuil_alerte"))
        .order_by(F("quantite_stock") - F("seuil_alerte"))[:6],
        "prochaines_interventions": Intervention.objects.filter(statut__in=["PLANIFIEE", "EN_COURS"])
        .select_related("machine").order_by("date_heure_debut")[:6],
    }
