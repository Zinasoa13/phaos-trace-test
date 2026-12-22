# Choix et présentation des outils et technologies

La plateforme PHAOS TRACE est une solution complète de traçabilité des produits, organisée autour d'une API centrale, d'une application web, d'une application mobile et de plusieurs services complémentaires. Les technologies suivantes ont été retenues pour assurer la cohérence du projet, la maintenabilité du code, le fonctionnement sur le terrain et la performance des traitements métier.

Les principaux critères de sélection sont la robustesse, la sécurité, l'interopérabilité, la scalabilité, la disponibilité hors ligne, le coût des licences, la qualité de la documentation et la taille de la communauté.

## Langages de programmation

### TypeScript

**#image :** `icons/svgviewer-png-output.png` — Source : [TypeScript](https://www.typescriptlang.org/)

**Description :** TypeScript est un langage typé basé sur JavaScript. Il ajoute au JavaScript la vérification statique des types, l'autocomplétion et les outils de refactorisation nécessaires aux applications de grande taille.

**Importance pour PHAOS TRACE :** TypeScript est utilisé dans les trois applications du projet : l'API, l'application web et l'application mobile. Le paquet `apps/packages/shared-types` permet également de partager certains types entre les différents composants. Cette approche améliore la cohérence des échanges entre le frontend, le backend et l'application terrain, tout en réduisant les erreurs liées aux données mal structurées.

**Critères de sélection :**

- Détection précoce des erreurs pendant la compilation.
- Interopérabilité avec les API, JSON et les bibliothèques JavaScript.
- Maintien d'une base technologique commune pour tout le monorepo.
- Écosystème npm vaste, open-source et fortement documenté.

### JavaScript

**#image :** `icons/javascript.png` — Source : [JavaScript](https://commons.wikimedia.org/wiki/File:JavaScript-logo.png)

**Description :** JavaScript est le langage d'exécution standard des applications web et de nombreuses applications Node.js. Dans PHAOS TRACE, il constitue avec TypeScript la base technique des interfaces React et des services exécutés côté serveur.

**Importance pour PHAOS TRACE :** JavaScript permet à Node.js d'exécuter l'API NestJS, de compiler les applications web avec Vite et de produire les scripts de développement, de test et de migration. Son interopérabilité est essentielle pour intégrer les bibliothèques, les API REST et les services tiers.

**Critères de sélection :**

- Exécution compatible avec les navigateurs modernes et Node.js.
- Forte disponibilité de bibliothèques spécialisées.
- Communauté importante et coût de licence nul.
- Bonne intégration avec les outils modernes de développement.

## Frameworks et bibliothèques principales

### NestJS

**#image :** `icons/icons8-nestjs-logo-48.png` — Source : [NestJS](https://nestjs.com/)

**Description :** NestJS est un framework Node.js basé sur TypeScript. Il structure les applications serveur autour de modules, de contrôleurs, de services, d'injection de dépendances et de composants tels que les gardes, filtres et intercepteurs.

**Importance pour PHAOS TRACE :** NestJS constitue le socle de l'API. Il organise les modules métier relatifs aux produits, lots, stocks, entrepôts, inventaires, distributions, transferts, expéditions, QR codes, alertes, utilisateurs, abonnements et intégration Dolibarr. Cette architecture facilite l'évolution d'une plateforme comportant de nombreux domaines fonctionnels.

**Critères de sélection :**

- Architecture modulaire adaptée aux applications métier complexes.
- Bonne prise en charge de TypeScript, des tests et de l'injection de dépendances.
- Support de l'authentification, des WebSockets, des tâches planifiées et des modules externes.
- Séparation claire des responsabilités et maintenance simplifiée.

### React

**#image :** `icons/react.png` — Source : [React](https://fr.react.dev/)

**Description :** React est une bibliothèque JavaScript permettant de construire des interfaces utilisateur à partir de composants réutilisables et de l'état applicatif.

**Importance pour PHAOS TRACE :** React est utilisé pour l'application web destinée aux tableaux de bord, aux imports, aux rapports, aux inventaires, aux stocks, aux produits, aux projets, aux utilisateurs et aux rapprochements. Les composants React rendent les écrans interactifs et favorisent la réutilisation des éléments d'interface.

**Critères de sélection :**

- Composants réutilisables et maintenables.
- Écosystème riche pour les formulaires, les cartes, les graphiques et les états.
- Excellente compatibilité avec TypeScript.
- Communauté mondiale et documentation abondante.

### Vite

**#image :** `icons/vite.png` — Source : [Vite](https://vite.dev/)

**Description :** Vite est un outil moderne de développement et de compilation des applications web. Il fournit un serveur de développement rapide, le remplacement à chaud des modules et une compilation optimisée pour la production.

**Importance pour PHAOS TRACE :** Vite sert à lancer et construire l'application web React. Il accélère le cycle de développement et réduit les délais de compilation, tout en produisant des ressources optimisées pour le navigateur.

**Critères de sélection :**

- Démarrage rapide et retour immédiat pendant le développement.
- Build de production optimisé.
- Bonne intégration avec React et TypeScript.
- Configuration simple et adaptée aux projets modernes.

### React Native avec Expo

**#image :** `icons/react_native.png` — Source : [React Native](https://reactnative.dev/)

**#image :** `icons/expo.png` — Source : [Expo](https://expo.dev/)

**Description :** React Native permet de développer des applications mobiles avec React et JavaScript. Expo ajoute des outils, des API natives et un environnement simplifié pour créer, tester et déployer les applications.

**Importance pour PHAOS TRACE :** Cette technologie alimente l'application mobile utilisée sur le terrain. Elle prend en charge les fonctions de lecture de QR codes, les inventaires, les transferts, les distributions, les expéditions, la géolocalisation, les photographies et le stockage local hors ligne.

**Critères de sélection :**

- Partage de compétences avec l'application web React.
- Accès simplifié aux fonctionnalités natives nécessaires au terrain.
- Possibilité de couvrir Android, iOS et le web depuis un socle proche.
- Écosystème actif et mises à jour rapides.

### Zustand

**#image :** `icons/zustand.png` — Source : [Zustand](https://github.com/pmndrs/zustand/discussions/1623)

**Description :** Zustand est une bibliothèque légère de gestion d'état pour React et React Native.

**Importance pour PHAOS TRACE :** Elle est utilisée sur le web et sur le mobile pour gérer notamment l'état de connexion et d'autres données applicatives accessibles à plusieurs écrans. Elle évite l'ajout de mécanismes trop lourds tout en maintenant une logique d'état centralisée et prévisible.

**Critères de sélection :**

- API simple avec peu de code répétitif.
- Compatibilité avec React et React Native.
- Faible empreinte de dépendance.
- Mise à jour réactive des composants consommateurs.

### TypeORM

**#image :** `icons/typeorm_dark.png` — Source : [TypeORM](https://typeorm.io/)

**Description :** TypeORM est un ORM TypeScript qui permet de modéliser les données, d'exécuter des requêtes, de gérer les relations et de produire des migrations pour une base relationnelle.

**Importance pour PHAOS TRACE :** TypeORM constitue la couche de persistance de l'API avec PostgreSQL. Les entités représentent les produits, lots, stocks, entrepôts, utilisateurs, organisations, transferts et autres objets métier. Les migrations rendent les évolutions du schéma de base de données reproductibles.

**Critères de sélection :**

- Types TypeScript cohérents avec les entités de NestJS.
- Support des relations, transactions et migrations.
- Compatibilité avec PostgreSQL.
- Centralisation des changements de schéma.

### Socket.IO

**#image :** `icons/socketio.png` — Source : [Socket.IO](https://devicons.io/icons/socketio/)

**Description :** Socket.IO est une bibliothèque de communication bidirectionnelle en temps réel entre un serveur et des clients web ou mobiles.

**Importance pour PHAOS TRACE :** Le backend expose des fonctionnalités WebSocket pour transmettre des événements en temps réel, notamment les alertes liées aux QR codes. Sur le web, le client reçoit ces informations afin d'actualiser immédiatement les écrans concernés.

**Critères de sélection :**

- Communication temps réel avec reconnexion automatique.
- Compatibilité avec les navigateurs et les applications mobiles.
- Support des événements et des groupes de communication.
- Réduction du besoin de polling périodique.

## Bases de données et services d'infrastructure

### PostgreSQL avec PostGIS

**#image :** `icons/postgresql.png` — Source : [PostgreSQL](https://www.postgresql.org/)

**#image :** `icons/postgis.png` — Source : [PostGIS](https://postgis.net/)

**Description :** PostgreSQL est un système de gestion de base de données relationnelle open-source conforme aux transactions ACID. PostGIS est son extension spécialisée dans les données géographiques.

**Importance pour PHAOS TRACE :** PostgreSQL sert de stockage principal aux produits, lots, stocks, entrepôts, inventaires, distributions, expéditions, transferts, QR codes et informations utilisateurs. PostGIS apporte les capacités nécessaires à la représentation et à l'analyse des données géospatiales utilisées par les cartes et les localisations.

**Critères de sélection :**

- Fiabilité transactionnelle et intégrité des données.
- Gestion avancée des relations et des types de données.
- Capacités géospatiales via PostGIS.
- Scalabilité, absence de licence et communauté mature.

### Redis

**#image :** `icons/redis.png` — Source : [Redis](https://redis.io/fr/)

**Description :** Redis est un magasin de données en mémoire utilisé pour le cache, les files de traitement, les compteurs et certaines communications rapides entre composants.

**Importance pour PHAOS TRACE :** Redis est intégré à l'infrastructure du projet pour accélérer les traitements qui bénéficient d'une mémoire rapide et pour prendre en charge les mécanismes asynchrones de l'API. Il permet notamment de réduire la charge sur PostgreSQL pour les opérations temporaires.

**Critères de sélection :**

- Temps d'accès très faible.
- Structures de données adaptées au cache et aux files.
- Forte capacité de montée en charge.
- Intégration simple avec Node.js et NestJS.

### Docker et Docker Compose

**#image :** `icons/docker.png` — Source : [Docker](https://www.docker.com/)

**Description :** Docker permet d'exécuter des applications dans des conteneurs isolés. Docker Compose coordonne plusieurs conteneurs à partir d'un fichier de configuration unique.

**Importance pour PHAOS TRACE :** Docker Compose démarre PostgreSQL/PostGIS et Redis avec des configurations reproductibles. Il permet également de lancer séparément Dolibarr avec MariaDB. Cette séparation simplifie l'installation, les tests et l'environnement de développement.

**Critères de sélection :**

- Reproduction fiable de l'environnement.
- Isolation des bases de données et des services.
- Démarrage et arrêt rapides.
- Adaptation à plusieurs systèmes d'exploitation.

## Gestionnaire de dépendances, tests et intégration ERP

### pnpm

**#image :** `icons/pnpm.png` — Source : [pnpm](https://pnpm.io/fr)

**Description :** pnpm est un gestionnaire de paquets orienté monorepo. Il utilise un stockage optimisé des dépendances et garantit des relations explicites entre les applications et les paquets.

**Importance pour PHAOS TRACE :** Le dépôt est organisé en monorepo avec des workspaces pour `apps/*` et `packages/*`. pnpm permet d'installer les dépendances une seule fois, d'exécuter une commande sur une application précise et de partager le paquet `@phaos/shared-types`.

**Critères de sélection :**

- Gestion efficace de l'espace disque.
- Support natif des workspaces.
- Cohérence des dépendances internes.
- Exécution ciblée des scripts par application.

### Jest

**#image :** `icons/jest.png` — Source : [Jest](https://techicons.dev/icons/jest)

**Description :** Jest est un environnement de test JavaScript et TypeScript proposant les assertions, les mocks, les tests unitaires, les tests d'intégration et les rapports de couverture.

**Importance pour PHAOS TRACE :** Jest est utilisé sur l'API pour tester les services, contrôleurs, modules de sécurité, synchronisations Dolibarr et règles métier. Il est également employé pour les tests unitaires de l'application mobile, afin de vérifier les comportements critiques avant intégration.

**Critères de sélection :**

- Exécution rapide des tests unitaires.
- Intégration avec TypeScript et TypeORM.
- Fonctionnalités de mock adaptées aux dépendances externes.
- Rapport de couverture utilisable pour suivre la qualité.

### Dolibarr

**#image :** `icons/dolibarr.png` — Source : [Dolibarr](https://www.dolibarr.org/)

**Description :** Dolibarr est une solution open-source de gestion ERP/CRM destinée aux produits, tiers, entrepôts, stocks, commandes et activités commerciales.

**Importance pour PHAOS TRACE :** Dolibarr est intégré à l'API pour synchroniser les produits, les tiers et certaines opérations commerciales. Son utilisation évite de recréer les fonctions de gestion ERP déjà nécessaires aux organisations et permet à PHAOS TRACE de se concentrer sur la traçabilité opérationnelle.

**Critères de sélection :**

- Interopérabilité via API HTTP.
- Fonctionnalités ERP existantes et extensibles.
- Réduction du développement des fonctions commerciales.
- Solution open-source déployable localement avec Docker.

### MariaDB

**#image :** `icons/mariadb.png` — Source : [MariaDB](https://mariadb.org/)

**Description :** MariaDB est un système de gestion de base de données relationnelle open-source compatible avec les environnements MySQL.

**Importance pour PHAOS TRACE :** MariaDB sert de base de données au conteneur Dolibarr. Sa séparation avec PostgreSQL permet de conserver une infrastructure cohérente : PostgreSQL pour PHAOS TRACE et MariaDB pour les données propres à Dolibarr.

**Critères de sélection :**

- Compatibilité avec Dolibarr.
- Robustesse, disponibilité et absence de licence.
- Déploiement simple avec Docker Compose.
- Isolation des données ERP et traçabilité.