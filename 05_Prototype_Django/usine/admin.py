from django.contrib import admin
from django.db.models import Count, F

from .models import (
    Achat, Atelier, Consommation, Equipe, Fournisseur, Incident, Intervention, LigneFabrication,
    LotProduction, Machine, Nomenclature, Operateur, Piece, Produit, TypeIncident,
)

admin.site.site_header = "GestUsine - administration"
admin.site.site_title = "GestUsine"
admin.site.index_title = "Gestion de l'usine"
admin.site.site_url = "/"

# ---------------------------------------------------------------- organisation


class OperateurInline(admin.TabularInline):
    model = Operateur
    extra = 0
    fields = ("matricule", "nom", "prenom", "date_entree")
    show_change_link = True


@admin.register(Equipe)
class EquipeAdmin(admin.ModelAdmin):
    list_display = ("num_equipe", "libelle", "responsable", "nb_membres")
    inlines = [OperateurInline]

    @admin.display(description="membres")
    def nb_membres(self, obj):
        return obj.membres.count()

    def formfield_for_foreignkey(self, db_field, request, **kwargs):
        # RG-P4 : on ne propose comme responsable que les membres de l'équipe
        if db_field.name == "responsable":
            obj_id = request.resolver_match.kwargs.get("object_id")
            kwargs["queryset"] = Operateur.objects.filter(equipe_id=obj_id) if obj_id else Operateur.objects.none()
        return super().formfield_for_foreignkey(db_field, request, **kwargs)


@admin.register(Operateur)
class OperateurAdmin(admin.ModelAdmin):
    list_display = ("matricule", "nom", "prenom", "equipe", "date_entree")
    list_filter = ("equipe",)
    search_fields = ("matricule", "nom", "prenom")


@admin.register(Atelier)
class AtelierAdmin(admin.ModelAdmin):
    list_display = ("num_atelier", "libelle", "responsable")


@admin.register(LigneFabrication)
class LigneFabricationAdmin(admin.ModelAdmin):
    list_display = ("num_ligne", "libelle", "atelier", "nb_operateurs_necessaires")
    list_filter = ("atelier",)


@admin.register(Machine)
class MachineAdmin(admin.ModelAdmin):
    list_display = ("code", "designation", "marque", "ligne", "etat", "date_mise_service")
    list_filter = ("etat", "ligne")
    search_fields = ("code", "designation", "marque")


# ------------------------------------------------------------------ production


@admin.register(Produit)
class ProduitAdmin(admin.ModelAdmin):
    list_display = ("reference", "designation", "prix_vente_unitaire", "quantite_stock")
    search_fields = ("reference", "designation")

    def get_readonly_fields(self, request, obj=None):
        # le stock évolue avec les lots (RG-P3), on ne le saisit qu'à la création
        return ("quantite_stock",) if obj else ()


class IncidentInline(admin.TabularInline):
    model = Incident
    extra = 0


@admin.register(LotProduction)
class LotProductionAdmin(admin.ModelAdmin):
    list_display = ("num_lot", "date_production", "ligne", "produit", "quantite_produite", "nb_incidents")
    list_filter = ("ligne", "produit", "date_production")
    search_fields = ("num_lot",)
    date_hierarchy = "date_production"
    filter_horizontal = ("operateurs",)
    inlines = [IncidentInline]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("ligne", "produit").annotate(_nb_inc=Count("incidents"))

    @admin.display(description="incidents", ordering="_nb_inc")
    def nb_incidents(self, obj):
        return obj._nb_inc

    def get_readonly_fields(self, request, obj=None):
        # changer la clé primaire créerait un nouveau lot au lieu de modifier celui-ci
        return ("num_lot",) if obj else ()


@admin.register(TypeIncident)
class TypeIncidentAdmin(admin.ModelAdmin):
    list_display = ("code_type", "libelle")


@admin.register(Incident)
class IncidentAdmin(admin.ModelAdmin):
    list_display = ("num_incident", "date_incident", "type", "lot", "temps_arret")
    list_select_related = ("type", "lot")
    list_filter = ("type",)
    date_hierarchy = "date_incident"
    search_fields = ("lot__num_lot", "description")
    autocomplete_fields = ("lot",)


# ------------------------------------------------------- maintenance et stock


class NomenclatureInline(admin.TabularInline):
    model = Nomenclature
    fk_name = "composee"
    extra = 0
    verbose_name = "composant"
    verbose_name_plural = "nomenclature (composants)"
    autocomplete_fields = ("composant",)


class SousSeuilFilter(admin.SimpleListFilter):
    title = "alerte stock"
    parameter_name = "alerte"

    def lookups(self, request, model_admin):
        return [("oui", "Sous le seuil d'alerte")]

    def queryset(self, request, queryset):
        if self.value() == "oui":
            return queryset.filter(quantite_stock__lte=F("seuil_alerte"))
        return queryset


@admin.register(Piece)
class PieceAdmin(admin.ModelAdmin):
    list_display = ("reference", "libelle", "prix_unitaire_ht", "quantite_stock", "seuil_alerte", "alerte")
    list_filter = (SousSeuilFilter,)
    search_fields = ("reference", "libelle")
    filter_horizontal = ("fournisseurs",)
    inlines = [NomenclatureInline]

    @admin.display(boolean=True, description="sous seuil")
    def alerte(self, obj):
        return obj.sous_seuil

    def get_readonly_fields(self, request, obj=None):
        # stock et prix évoluent avec les achats et consommations (RG-M2, RG-S1, RG-S3)
        return ("quantite_stock", "prix_unitaire_ht") if obj else ()


@admin.register(Fournisseur)
class FournisseurAdmin(admin.ModelAdmin):
    list_display = ("code_fournisseur", "raison_sociale", "telephone", "adresse")
    search_fields = ("code_fournisseur", "raison_sociale")


@admin.register(Achat)
class AchatAdmin(admin.ModelAdmin):
    list_display = ("num_achat", "date_achat", "piece", "fournisseur", "quantite", "prix_achat")
    list_select_related = ("piece", "fournisseur")
    list_filter = ("fournisseur",)
    date_hierarchy = "date_achat"
    autocomplete_fields = ("piece", "fournisseur")


class ConsommationInline(admin.TabularInline):
    model = Consommation
    extra = 1
    autocomplete_fields = ("piece",)


@admin.register(Intervention)
class InterventionAdmin(admin.ModelAdmin):
    list_display = ("num_intervention", "date_heure_debut", "machine", "type_maintenance", "statut", "duree")
    list_filter = ("statut", "type_maintenance", "machine__ligne")
    date_hierarchy = "date_heure_debut"
    filter_horizontal = ("operateurs",)
    autocomplete_fields = ("machine",)
    inlines = [ConsommationInline]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("machine")

