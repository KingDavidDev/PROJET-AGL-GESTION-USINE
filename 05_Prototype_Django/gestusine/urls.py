from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import path

from usine.views import tableau_de_bord

urlpatterns = [
    path("", tableau_de_bord, name="tableau_de_bord"),
    path("connexion/", auth_views.LoginView.as_view(redirect_authenticated_user=True), name="login"),
    path("deconnexion/", auth_views.LogoutView.as_view(), name="logout"),
    path("admin/", admin.site.urls),
]
