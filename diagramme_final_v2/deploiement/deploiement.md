# Diagrammes de déploiement — PHAOS TRACE (v2)

Ce document présente le déploiement de **PHAOS TRACE** en **trois diagrammes distincts**, selon la cible de déploiement :

1. **Application mobile** : build en APK Android ;
2. **Plateforme web** : déploiement sur le serveur **Alapandas** ;
3. **Dolibarr et MariaDB** : déploiement sur serveur dédié (Nginx + Let's Encrypt), avec l'API PHAOS TRACE (NestJS) selon le schéma fourni.

Les composants, ports et variables de configuration proviennent du projet (`apps/mobile`, `apps/web`, `apps/api`, `docker-compose.yml`, `dolibarr/docker-compose.yml`) et du schéma de déploiement fourni ; les points qui ne figurent dans aucun des deux sont listés en fin de document.

## Sommaire

1. [Application mobile (APK Android)](#1-application-mobile-apk-android)
2. [Plateforme web (serveur Alapandas)](#2-plateforme-web-serveur-alapandas)
3. [Dolibarr, MariaDB et API PHAOS TRACE](#3-dolibarr-mariadb-et-api-phaos-trace)
4. [Remarques](#4-remarques)

## Conventions

- Notation UML : `node` = nœud d'exécution (appareil, serveur, réseau), `artifact` = livrable déployé, `component` = composant logiciel, `database` = base de données ; les nœuds imbriqués représentent ce qui s'exécute à l'intérieur d'un serveur ; un nœud « (voir diagramme 3) » est décrit dans un autre diagramme.
- Les liens indiquent le protocole et, lorsqu'il est connu, le port.
- Structure inspirée de l'exemple fourni (nœuds imbriqués, liens `-->` avec libellé), avec les directives d'espacement habituelles (`linetype ortho`, `nodesep`, `ranksep`, texte centré).

---

## 1. Application mobile (APK Android)

Application **COOKTRACE** (Expo / React Native, `apps/mobile`), compilée en **APK** et installée sur le smartphone Android de l'agent terrain, du revendeur, du Responsable produit et du Responsable entreprise. Les données saisies hors connexion sont stockées dans une base **SQLite locale** puis synchronisées avec l'API. L'appareil photo et le GPS sont utilisés pour les preuves de mouvement.

```plantuml
@startuml
title Déploiement 1 : Application mobile (APK Android)
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam defaultTextAlignment center

node "Smartphone Android" {
  artifact "COOKTRACE.apk (build Expo)" as APK
  component "Application mobile COOKTRACE (Expo / React Native)" as APP
  database "SQLite locale (mode hors ligne)" as SQLITE
  component "Appareil photo et GPS" as CAPT
}

node "Internet" as NET

node "Serveur Dolibarr (API PHAOS TRACE, voir diagramme 3)" as API

APK --> APP : installe
APP --> SQLITE : stockage local
APP --> CAPT : preuves (photos, GPS)
APP --> NET : HTTPS / REST (JWT)
NET --> API

@enduml
```

---

## 2. Plateforme web (serveur Alapandas)

Application **React** (`apps/web`) compilée par `vite build` ; le dossier généré `dist` est hébergé sur le serveur **Alapandas**. Le navigateur télécharge l'application, puis communique directement avec l'API (REST, cookie de rafraîchissement HttpOnly, WebSocket pour les alertes en temps réel) et avec un serveur de tuiles OpenStreetMap pour la cartographie. L'adresse de l'API est fixée au build par `VITE_API_URL`.

```plantuml
@startuml
title Déploiement 2 : Plateforme web (serveur Alapandas)
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam defaultTextAlignment center

node "Poste utilisateur" {
  component "Navigateur web (Superadmin, Responsable entreprise, Ministère)" as NAV
}

node "Internet" as NET

node "Serveur Alapandas" {
  artifact "Plateforme web (build Vite : apps/web/dist), téléchargée par le navigateur" as DIST
}

node "Serveur de tuiles OpenStreetMap (fond de carte)" as OSM

node "Serveur Dolibarr (API REST + WebSocket, voir diagramme 3)" as API

NAV --> NET : HTTPS
NET --> DIST
NET --> API
NET --> OSM

@enduml
```

---

## 3. Dolibarr, MariaDB et API PHAOS TRACE

Serveur déployé selon le schéma fourni, qui héberge aussi l'API : **Nginx** avec **Let's Encrypt** (certificat automatique, HTTPS port 443) est l'unique point d'entrée depuis Internet. **Dolibarr** n'est pas exposé directement sur Internet et **MariaDB** n'est accessible que sur le réseau privé. L'**API PHAOS TRACE (NestJS)** échange avec Dolibarr en REST avec la clé `DOLAPIKEY` ; elle s'appuie sur **PostgreSQL/PostGIS** et **Redis**, comme dans le `docker-compose.yml` du projet.

```plantuml
@startuml
title Déploiement 3 : Dolibarr, MariaDB et API PHAOS TRACE
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam defaultTextAlignment center

node "Internet (utilisateurs, agents terrain, plateforme web)" as NET

node "Serveur Dolibarr" {
  node "Accès public" {
    artifact "Nginx + Let's Encrypt (HTTPS 443)" as NGINX
  }

  node "Applications (réseau privé)" {
    component "Dolibarr" as DOLI
    component "PHAOS TRACE : NestJS (API REST + DOLAPIKEY)" as API
  }

  node "Bases de données (réseau privé uniquement)" {
    database "MariaDB" as MARIA
    database "PostgreSQL / PostGIS" as PG
    database "Redis" as REDIS
  }
}

NET --> NGINX
NGINX --> DOLI : HTTP
NGINX --> API : proxy HTTP
DOLI --> MARIA : SQL
API --> DOLI : REST + DOLAPIKEY
API --> PG : SQL
API --> REDIS : cache et sessions

@enduml
```

---

## 4. Remarques

- **Issu du schéma fourni** : Internet → Nginx + Let's Encrypt (HTTPS 443) → Dolibarr et MariaDB (réseau privé uniquement) ↔ PHAOS TRACE NestJS (API REST + `DOLAPIKEY`).
- **Issu du code du projet** : SQLite locale, appareil photo et GPS (mobile) ; `vite build` et variables `VITE_API_URL` et `VITE_OSM_TILE_URL` (web) ; PostgreSQL/PostGIS et Redis (`docker-compose.yml`) ; REST + WebSocket (API, `socket.io`).
- **Confirmé par vous** : l'API PHAOS TRACE (NestJS) est déployée sur le serveur Dolibarr.
- **À confirmer par vous** (absent du schéma et du code) :
  - PostgreSQL/PostGIS et Redis, requis par l'API, sont placés sur ce même serveur (hypothèse : ils accompagnent l'API) ;
  - le routage Nginx vers l'API (`proxy HTTP`), non représenté explicitement dans le schéma ;
  - le fonctionnement d'Alapandas comme simple hébergeur du dossier `dist` statique.
