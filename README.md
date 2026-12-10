# GestUsine : gestion de la production et de la maintenance d'une usine

Projet de l'**Atelier Génie Logiciel**, TWIN 2, ESATIC (année 2026-2027).

Le sujet porte sur l'informatisation d'une usine : ateliers, lignes de fabrication, lots de
production, opérateurs et équipes, incidents, maintenance des machines, stock de pièces,
fournisseurs et nomenclature. Le dépôt rassemble tout le travail du groupe : l'analyse,
la conception UML et Merise, le suivi Scrum, le prototype web et le rapport final.

![Tableau de bord du prototype](03_Rapport/captures/C02_tableau_de_bord.png)

## Contenu du dépôt

| Dossier | Contenu |
|---|---|
| [`01_Analyse_Conception/`](01_Analyse_Conception) | Les 18 diagrammes (cas d'utilisation, séquence, classes, MCD, activité, états, déploiement…), le MLD et le script SQL du MPD (MySQL) |
| [`02_Prototype_GestUsine/`](02_Prototype_GestUsine) | Le prototype : application web Node.js + SQLite |
| [`03_Rapport/`](03_Rapport) | Le rapport complet (Word et PDF) et les captures d'écran de l'application |
| [`04_Gestion_Agile_Scrum/`](04_Gestion_Agile_Scrum) | Le Product Backlog (27 user stories), le découpage en sprints et le burndown |
| [`05_Prototype_Django/`](05_Prototype_Django) | Portage expérimental du prototype avec Django + SQLite (le prototype de référence reste la version Node.js) |

## Réponses aux questions du sujet

Toutes les réponses se trouvent dans le [rapport](03_Rapport/Rapport_Projet_GestUsine_TWIN2.pdf) :

| Question | Rapport | Diagramme(s) |
|---|---|---|
| Q1. Description textuelle des fonctionnalités | §3.2 | — |
| Q2. Diagramme de cas d'utilisation global | §6.2 | [03_Cas_utilisation_global](01_Analyse_Conception/diagrammes/03_Cas_utilisation_global.png) |
| Q3. Diagrammes de cas d'utilisation spécifiques | §6.3 | [production](01_Analyse_Conception/diagrammes/04_CU_specifique_production.png), [maintenance](01_Analyse_Conception/diagrammes/05_CU_specifique_maintenance.png), [stock](01_Analyse_Conception/diagrammes/06_CU_specifique_stock.png) |
| Q4. Scénarios textuels | §6.4 | — |
| Q5. Diagrammes de séquence | chapitre 7 | [07](01_Analyse_Conception/diagrammes/07_Sequence_authentification.png), [08](01_Analyse_Conception/diagrammes/08_Sequence_enregistrer_lot.png), [09](01_Analyse_Conception/diagrammes/09_Sequence_declarer_incident.png), [10](01_Analyse_Conception/diagrammes/10_Sequence_intervention_maintenance.png) |
| Q6. Diagramme de classes | §8.1 | [11_Diagramme_de_classes](01_Analyse_Conception/diagrammes/11_Diagramme_de_classes.png), [12_MCD](01_Analyse_Conception/diagrammes/12_MCD_PowerAMC.png) |

## Le prototype en bref

- **Production** : lots (ligne, produit, opérateurs, quantité), produits et stock.
- **Incidents** : déclaration par type, lot concerné, temps d'arrêt.
- **Maintenance** : interventions préventives et correctives, opérateurs, pièces consommées,
  mise à jour automatique de l'état des machines.
- **Stock de pièces** : nomenclature des pièces composées, fournisseurs, historique des prix d'achat,
  alertes de seuil.
- **Tableau de bord** : production sur 14 jours, arrêts par type, état du parc, MTTR.
- **Sécurité** : connexion, cinq profils (administrateur, responsable de production,
  responsable maintenance, opérateur, magasinier) et droits par profil.

**Technologies** : Node.js (22.5 ou plus récent), SQLite intégré (`node:sqlite`),
HTML/CSS/JavaScript côté navigateur. Aucune dépendance externe.

### Lancer l'application

```bash
cd 02_Prototype_GestUsine
npm start
```

Ouvrir ensuite http://localhost:3000. Au premier lancement, la base est créée et remplie
avec les données d'une usine fictive. Les comptes de démonstration sont indiqués dans le
[README du prototype](02_Prototype_GestUsine/README.md).

### Lancer les tests

```bash
cd 02_Prototype_GestUsine
npm test
```

## Déploiement sur AWS EC2

Une seule instance suffit : le même serveur Node.js sert les pages web et l'API, et la base
SQLite est un fichier sur le disque de l'instance. Nginx reçoit les visiteurs sur le port 80
et transmet les requêtes à l'application, qui tourne sur le port 3000.

### 1. Créer l'instance

Dans la console AWS (EC2 → *Launch instance*) :

- **AMI** : Ubuntu Server 24.04 LTS ;
- **type** : `t3.micro` (ou `t2.micro`) ;
- **paire de clés** : en créer une et garder le fichier `.pem` ;
- **groupe de sécurité** : SSH (22) limité à son adresse IP, HTTP (80) ouvert à tous.

Se connecter ensuite à l'instance :

```bash
ssh -i ma-cle.pem ubuntu@ADRESSE_IP
```

### 2. Installer Node.js, Nginx et Git

Le projet demande Node.js 22.5 au minimum (module `node:sqlite`) ; on installe la version 24.

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs nginx git
```

### 3. Récupérer le projet

```bash
git clone https://github.com/KingDavidDev/PROJET-AGL-GESTION-USINE.git ~/gestusine
cd ~/gestusine/02_Prototype_GestUsine && npm test
```

Si le dépôt est privé, Git demande un *Personal Access Token* GitHub à la place du mot de passe.

### 4. Lancer l'application comme service

```bash
sudo tee /etc/systemd/system/gestusine.service > /dev/null <<'EOF'
[Unit]
Description=GestUsine
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/gestusine/02_Prototype_GestUsine
ExecStart=/usr/bin/node server.js
Environment=PORT=3000
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now gestusine
```

### 5. Configurer Nginx

```bash
sudo tee /etc/nginx/sites-available/gestusine > /dev/null <<'EOF'
server {
    listen 80;
    server_name _;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
EOF
sudo ln -sf /etc/nginx/sites-available/gestusine /etc/nginx/sites-enabled/gestusine
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

L'application est alors accessible sur `http://ADRESSE_IP`.

### 6. Mettre à jour

```bash
cd ~/gestusine && git pull && sudo systemctl restart gestusine
```

### Remarques

- Changer les mots de passe des comptes de démonstration dès la mise en ligne
  (bouton « Mot de passe » dans l'application), puisqu'ils sont publiés dans ce dépôt.
- L'adresse IP publique change à chaque arrêt de l'instance ; une *Elastic IP* permet de la fixer.
- Avec un nom de domaine, `certbot --nginx` ajoute le HTTPS gratuitement.
- Les sessions sont gardées en mémoire : un redémarrage du service déconnecte les utilisateurs.

### Ajouter la version Django sur la même instance

La [version Django](05_Prototype_Django) peut tourner à côté de la version Node.js, sur la
même instance (une `t3.micro` suffit pour les deux). Les deux applications ne partagent ni
leur base ni leurs dépendances :

| | Node.js | Django |
|---|---|---|
| Adresse publique | `http://ADRESSE_IP` (port 80) | `http://ADRESSE_IP:8080` |
| Serveur d'application | Node sur le port 3000 | Gunicorn sur le port 8000 |
| Service systemd | `gestusine` | `gestusine-django` |
| Base SQLite | `02_Prototype_GestUsine/data/` | `05_Prototype_Django/data/` |

Dans la console AWS, ajouter au groupe de sécurité une règle entrante **TCP 8080** ouverte à tous.

#### 1. Installer Python et préparer l'application

Ubuntu 24.04 fournit Python 3.12, la version minimale demandée par Django 6.

```bash
sudo apt-get install -y python3-venv
cd ~/gestusine/05_Prototype_Django
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

#### 2. Écrire la configuration de production

```bash
sudo tee /etc/gestusine-django.env > /dev/null <<EOF
DJANGO_DEBUG=0
DJANGO_SECRET_KEY=$(python3 -c 'import secrets; print(secrets.token_urlsafe(50))')
DJANGO_ALLOWED_HOSTS=ADRESSE_IP
DJANGO_CSRF_ORIGINS=http://ADRESSE_IP:8080
EOF
sudo chmod 600 /etc/gestusine-django.env
```

Remplacer `ADRESSE_IP` par l'adresse publique de l'instance (ou le nom de domaine).
La clé secrète est générée une fois pour toutes : elle ne doit jamais être publiée dans le dépôt.

#### 3. Créer la base et les fichiers statiques

```bash
cd ~/gestusine/05_Prototype_Django
set -a; source <(sudo cat /etc/gestusine-django.env); set +a
.venv/bin/python manage.py migrate
.venv/bin/python manage.py seed_demo --oui
.venv/bin/python manage.py collectstatic --noinput
.venv/bin/python manage.py test
```

`collectstatic` rassemble les CSS, images et fichiers de l'administration dans `staticfiles/`,
que Nginx sert directement.

#### 4. Lancer Gunicorn comme service

```bash
sudo tee /etc/systemd/system/gestusine-django.service > /dev/null <<'EOF'
[Unit]
Description=GestUsine (Django)
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/gestusine/05_Prototype_Django
EnvironmentFile=/etc/gestusine-django.env
ExecStart=/home/ubuntu/gestusine/05_Prototype_Django/.venv/bin/gunicorn gestusine.wsgi --bind 127.0.0.1:8000 --workers 2
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now gestusine-django
```

#### 5. Ajouter le site dans Nginx

Nginx (utilisateur `www-data`) doit pouvoir traverser le dossier personnel pour lire les
fichiers statiques :

```bash
sudo chmod o+x /home/ubuntu
sudo tee /etc/nginx/sites-available/gestusine-django > /dev/null <<'EOF'
server {
    listen 8080;
    server_name _;
    location /static/ {
        alias /home/ubuntu/gestusine/05_Prototype_Django/staticfiles/;
    }
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host:$server_port;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
sudo ln -sf /etc/nginx/sites-available/gestusine-django /etc/nginx/sites-enabled/gestusine-django
sudo nginx -t && sudo systemctl reload nginx
```

La version Django est alors accessible sur `http://ADRESSE_IP:8080`.

#### 6. Mettre à jour

```bash
cd ~/gestusine && git pull
cd 05_Prototype_Django
set -a; source <(sudo cat /etc/gestusine-django.env); set +a
.venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py collectstatic --noinput
sudo systemctl restart gestusine-django gestusine
```

#### Remarques

- Ne pas relancer `seed_demo` sur le serveur après la mise en ligne : il efface toutes les
  données, comptes compris.
- Comme pour la version Node.js, changer les mots de passe de démonstration dès la mise en
  ligne (lien « Modifier le mot de passe » de l'administration).
- Avec un nom de domaine, le plus propre est un sous-domaine par version
  (`django.mondomaine` sur le port 80) plutôt que le port 8080. Une fois le HTTPS en place
  avec `certbot --nginx`, ajouter `DJANGO_HTTPS=1` dans `/etc/gestusine-django.env` et mettre
  `https://` dans `DJANGO_CSRF_ORIGINS`.

## Méthode de travail

Le projet a été mené en **Scrum** avec des sprints d'une semaine. Le backlog a été priorisé
avec la méthode MoSCoW et suivi sur iceScrum. Le détail (rôles, plan de release, burndown,
risques) est dans la partie 2 du rapport.

## Captures d'écran

| Connexion | Fiche d'intervention | Nomenclature |
|---|---|---|
| ![Connexion](03_Rapport/captures/C01_connexion.png) | ![Intervention](03_Rapport/captures/C07_fiche_intervention.png) | ![Nomenclature](03_Rapport/captures/C10_nomenclature.png) |

## Équipe

- NOM Prénom
- NOM Prénom
- NOM Prénom

Encadreur : NOM Prénom
