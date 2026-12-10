from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models


class Role(models.TextChoices):
    ADMIN = "ADMIN", "Administrateur"
    RESP_PROD = "RESP_PROD", "Responsable de production"
    RESP_MAINT = "RESP_MAINT", "Responsable maintenance"
    OPERATEUR = "OPERATEUR", "Opérateur"
    MAGASINIER = "MAGASINIER", "Magasinier"


class UtilisateurManager(UserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        # `manage.py createsuperuser` crée un compte au rôle Administrateur
        extra_fields.setdefault("role", Role.ADMIN)
        return super().create_superuser(username, email, password, **extra_fields)


class Utilisateur(AbstractUser):
    """
    UTILISATEUR (IDUTILISATEUR, #MATRICULE, LOGIN, MOTDEPASSE, NOMCOMPLET, ROLE, ACTIF)

    Correspondance avec le MLD : LOGIN = username, MOTDEPASSE = password
    (haché par Django), NOMCOMPLET = first_name + last_name, ACTIF = is_active,
    dernière connexion = last_login.
    """

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.OPERATEUR)
    operateur = models.ForeignKey(
        "usine.Operateur",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="comptes",
        db_column="matricule",
        verbose_name="opérateur lié",
    )

    objects = UtilisateurManager()

    class Meta:
        db_table = "utilisateur"
        verbose_name = "utilisateur"

    @property
    def nom_complet(self):
        return self.get_full_name() or self.username

    def save(self, *args, **kwargs):
        # Tous les comptes passent par l'interface d'administration ;
        # le rôle ADMIN a tous les droits, les autres reçoivent ceux de leur groupe.
        self.is_staff = True
        self.is_superuser = self.role == Role.ADMIN
        super().save(*args, **kwargs)
        from .roles import affecter_groupe

        affecter_groupe(self)
