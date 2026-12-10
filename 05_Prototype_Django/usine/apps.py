from django.apps import AppConfig


class UsineConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "usine"
    verbose_name = "Usine (production, maintenance, stock)"

    def ready(self):
        from . import signals  # noqa: F401  (enregistre les signaux)
