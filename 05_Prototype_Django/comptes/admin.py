from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Utilisateur


@admin.register(Utilisateur)
class UtilisateurAdmin(UserAdmin):
    list_display = ("username", "nom_complet", "role", "operateur", "is_active", "last_login")
    list_filter = ("role", "is_active")
    search_fields = ("username", "first_name", "last_name")
    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("Identité", {"fields": ("first_name", "last_name", "email", "operateur")}),
        ("Droits", {"fields": ("role", "is_active")}),
        ("Historique", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("username", "password1", "password2")}),
        ("Identité et rôle", {"fields": ("first_name", "last_name", "operateur", "role")}),
    )
    readonly_fields = ("last_login", "date_joined")

    def save_related(self, request, form, formsets, change):
        # le formulaire réécrit les groupes après save() : on remet celui du rôle
        super().save_related(request, form, formsets, change)
        from .roles import affecter_groupe

        affecter_groupe(form.instance)

    def get_readonly_fields(self, request, obj=None):
        ro = list(super().get_readonly_fields(request, obj))
        # on ne peut ni se désactiver ni se retirer ses propres droits
        if obj is not None and obj.pk == request.user.pk:
            ro += ["role", "is_active"]
        return ro

    def has_delete_permission(self, request, obj=None):
        if obj is not None and obj.pk == request.user.pk:
            return False
        return super().has_delete_permission(request, obj)
