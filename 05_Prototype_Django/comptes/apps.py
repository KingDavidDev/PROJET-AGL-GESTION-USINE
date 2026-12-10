from django.apps import AppConfig
from django.db.models.signals import post_migrate


class ComptesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "comptes"
    verbose_name = "Sécurité et comptes"

    def ready(self):
        from .roles import creer_groupes

        post_migrate.connect(creer_groupes, dispatch_uid="comptes_creer_groupes")
