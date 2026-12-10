from django.contrib.auth.decorators import login_required
from django.shortcuts import render

from .tableau_de_bord import indicateurs


@login_required
def tableau_de_bord(request):
    try:
        jours = min(max(int(request.GET.get("jours", 30)), 1), 365)
    except ValueError:
        jours = 30
    return render(request, "usine/tableau_de_bord.html", indicateurs(jours))
