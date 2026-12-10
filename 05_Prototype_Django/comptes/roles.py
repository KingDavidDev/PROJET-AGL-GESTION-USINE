"""
Droits de chaque rôle, traduits en groupes Django.

Les groupes sont (re)créés après chaque `migrate`, puis chaque utilisateur
est placé dans le groupe de son rôle à l'enregistrement.
"""

from django.contrib.auth.models import Group, Permission

from .models import Role

TOUT = ("add", "change", "delete", "view")
LECTURE = ("view",)

# modèle de l'application "usine" -> actions autorisées
DROITS = {
    Role.RESP_PROD: {
        "equipe": TOUT,
        "operateur": TOUT,
        "atelier": TOUT,
        "lignefabrication": TOUT,
        "produit": TOUT,
        "lotproduction": TOUT,
        "typeincident": TOUT,
        "incident": TOUT,
        "machine": LECTURE,
    },
    Role.RESP_MAINT: {
        "machine": TOUT,
        "intervention": TOUT,
        "consommation": TOUT,
        "piece": LECTURE,
        "operateur": LECTURE,
        "lignefabrication": LECTURE,
    },
    Role.MAGASINIER: {
        "piece": TOUT,
        "nomenclature": TOUT,
        "fournisseur": TOUT,
        "achat": TOUT,
        "intervention": LECTURE,
        "consommation": LECTURE,
    },
    # l'opérateur consulte tout mais ne modifie rien
    Role.OPERATEUR: {
        m: LECTURE
        for m in (
            "equipe", "operateur", "atelier", "lignefabrication", "machine", "produit",
            "lotproduction", "typeincident", "incident", "piece", "nomenclature",
            "fournisseur", "achat", "intervention", "consommation",
        )
    },
}


def creer_groupes(**kwargs):
    for role, modeles in DROITS.items():
        groupe, _ = Group.objects.get_or_create(name=role.label)
        codenames = [f"{action}_{modele}" for modele, actions in modeles.items() for action in actions]
        perms = Permission.objects.filter(content_type__app_label="usine", codename__in=codenames)
        groupe.permissions.set(perms)


def affecter_groupe(utilisateur):
    noms_roles = [r.label for r in DROITS]
    utilisateur.groups.remove(*Group.objects.filter(name__in=noms_roles))
    if utilisateur.role in DROITS:
        groupe = Group.objects.filter(name=Role(utilisateur.role).label).first()
        if groupe:
            utilisateur.groups.add(groupe)
