# PHAOS TRACE

PHAOS TRACE est une plateforme de traçabilité et de gestion de produits. Elle accompagne les opérations de réception, de stockage, de distribution et de transfert, depuis la gestion des lots et des QR codes jusqu'au suivi des expéditions et à la consultation de l'historique des produits.

Le projet est organisé en monorepo pnpm et comprend trois applications :

- **API** : service NestJS fournissant les fonctionnalités métier, l'authentification, les contrôles d'accès et les échanges avec la base de données et Dolibarr.
- **Web** : interface React pour les tableaux de bord et la gestion des produits, stocks, entrepôts, distributions, projets, utilisateurs, imports et rapprochements.
- **Mobile** : application Expo/React Native destinée aux opérations sur le terrain, notamment la lecture de QR codes, les inventaires, les transferts, les distributions et les expéditions.

La plateforme utilise PostgreSQL avec PostGIS pour les données et Redis pour les services de cache/traitement. Dolibarr peut être lancé séparément pour la gestion commerciale et la synchronisation des données concernées. Les types partagés entre applications se trouvent dans `apps/packages/shared-types`.

## Prérequis

- Node.js et pnpm (version déclarée dans `package.json` : **pnpm 10.17.1**)
- Docker avec le plugin Docker Compose
- Pour l'application mobile : Expo Go ou un émulateur/simulateur compatible

## Installation

Depuis la racine du dépôt :

```powershell
pnpm install
Copy-Item apps\api\.env.example apps\api\.env
Copy-Item apps\web\.env.example apps\web\.env
```

Configurez ensuite les fichiers `.env` avant de démarrer les applications. Ces fichiers sont ignorés par Git : ne les publiez pas et n'y mettez pas de secrets réutilisés ailleurs.

### Configuration de la base et de l'API

Le compose racine attend un fichier `.env` à la racine du dépôt. Créez-le avec les paramètres de PostgreSQL et Redis, par exemple :

```dotenv
POSTGRES_USER=phaos_admin
POSTGRES_PASSWORD=choisir-un-mot-de-passe-local
POSTGRES_DB=phaos_trace_db
POSTGRES_PORT=5432
REDIS_PORT=6379
```

Dans `apps/api/.env`, renseignez les mêmes identifiants PostgreSQL (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`) ainsi que :

```dotenv
POSTGRES_HOST=localhost
REDIS_HOST=localhost
REDIS_PORT=6379
PORT=3000
```

Conservez également les paramètres présents dans `apps/api/.env.example`. En particulier, remplacez les secrets JWT par deux valeurs aléatoires distinctes d'au moins 32 caractères. Pour utiliser l'intégration Dolibarr, configurez l'URL de son API, sa clé API et l'identifiant de l'entrepôt par défaut (`DOLIBARR_API_URL`, `DOLIBARR_API_KEY`, `DOLIBARR_WAREHOUSE_ID`).

## Démarrer les trois applications

Lancez chaque commande dans un terminal séparé, depuis la racine du dépôt.

### API

```powershell
pnpm --filter api start:dev
```

L'API est disponible à l'adresse `http://localhost:3000`. Avant le premier démarrage, lancez les migrations de la base :

```powershell
pnpm --filter api migration:run
```

### Web

Vérifiez que `apps/web/.env` contient `VITE_API_URL=http://localhost:3000`, puis lancez :

```powershell
pnpm --filter web dev
```

Vite affiche l'adresse locale, généralement `http://localhost:5173`.

### Mobile

Dans `apps/mobile/.env`, définissez `EXPO_PUBLIC_API_URL` vers l'API. Pour un téléphone physique, utilisez l'adresse IP locale de l'ordinateur qui exécute l'API, par exemple `http://192.168.1.25:3000` (et non `localhost`).

```dotenv
EXPO_PUBLIC_API_URL=http://<adresse-IP-de-votre-ordinateur>:3000
```

Puis lancez Expo :

```powershell
pnpm --filter mobile start
```

Les variantes de démarrage direct sont également disponibles :

```powershell
pnpm --filter mobile android
pnpm --filter mobile ios
pnpm --filter mobile web
```

## Docker Compose

Les deux fichiers Compose sont indépendants. Exécutez les commandes depuis la racine du dépôt.

### PostgreSQL et Redis

Le fichier racine `docker-compose.yml` démarre PostgreSQL/PostGIS et Redis. Après avoir créé le `.env` racine (voir la configuration ci-dessus), lancez :

```powershell
docker compose up -d
```

Afficher l'état et les journaux :

```powershell
docker compose ps
docker compose logs -f
```

Arrêter les services sans supprimer les données persistées :

```powershell
docker compose down
```

Pour ouvrir une session PostgreSQL dans le conteneur :

```powershell
docker exec -it phaos_postgres psql -U phaos_admin -d phaos_trace_db
```

Quittez `psql` avec `\q`.

### Dolibarr

Le fichier `dolibarr/docker-compose.yml` démarre Dolibarr et sa base MariaDB sur le port `8081` :

```powershell
docker compose -f dolibarr/docker-compose.yml up -d
```

Dolibarr est accessible à l'adresse `http://localhost:8081`. Pour consulter les journaux ou arrêter cette stack :

```powershell
docker compose -f dolibarr/docker-compose.yml logs -f
docker compose -f dolibarr/docker-compose.yml down
```

La configuration de développement Dolibarr est distincte de PostgreSQL : elle utilise MariaDB et des volumes dédiés. Avant toute utilisation en production, remplacez les identifiants de démonstration définis dans ce compose et configurez les secrets hors du dépôt.

## Commandes de développement utiles

```powershell
# Compiler l'API
pnpm --filter api build

# Exécuter les tests de l'API
pnpm --filter api test

# Compiler le web
pnpm --filter web build

# Exécuter les tests unitaires mobiles
pnpm --filter mobile test:unit
```

## Repères dans le dépôt

```text
apps/
  api/                    API NestJS, modules métier et migrations PostgreSQL
  web/                    Interface web React + Vite
  mobile/                 Application Expo / React Native
  packages/shared-types/  Types partagés
docker-compose.yml        PostgreSQL/PostGIS et Redis
dolibarr/
  docker-compose.yml      Dolibarr et MariaDB
```
