# Titre : Tâche 10.1 - Audit global et cartographie des termes anglais à remplacer par les termes français métier

# description

Cette tâche réalise un inventaire exhaustif de l'ensemble des identifiants, rôles, enums, colonnes de base de données, propriétés DTO/API et libellés d'interface actuellement rédigés en anglais dans le projet **PHAOS TRACE**, afin d'établir la table de correspondance officielle en français métier (ex. `DONOR` $$\rightarrow$$ `BAILLEUR`, `MINISTRY` $$\rightarrow$$ `MINISTERE`, `WAREHOUSE` $$\rightarrow$$ `ENTREPOT`, `PRODUCT` $$\rightarrow$$ `PRODUIT`, `HOUSEHOLD` $$\rightarrow$$ `MENAGE`, `SALE` $$\rightarrow$$ `VENTE`, `RETAILER` $$\rightarrow$$ `REVENDEUR`, `WARRANTY` $$\rightarrow$$ `GARANTIE`, etc.) et de garantir une cohérence totale de la base de données jusqu'à l'interface utilisateur.

# taches technique

* **Audit complet du monorepo (`apps/api`, `apps/web`, `apps/mobile`)** :

  * Scanner les entités TypeORM, les types `ENUM` PostgreSQL, les migrations, les DTOs, les guards de rôles et les endpoints REST dans `apps/api/src/`.

  * Scanner les types TypeScript, services API, stores, routes, constantes et composants d'interface dans `apps/web/src/` et `apps/mobile/src/`.

* **Établissement du dictionnaire de correspondance officiel (Anglais** $$\rightarrow$$ **Français)** :

  * **Rôles & Profils** : `DONOR` $$\rightarrow$$ `BAILLEUR`, `MINISTRY` $$\rightarrow$$ `MINISTERE`, `ENTERPRISE_MANAGER` / `COMPANY` $$\rightarrow$$ `RESPONSABLE_ENTREPRISE`, `FIELD_AGENT` $$\rightarrow$$ `AGENT_TERRAIN`, `RETAILER` $$\rightarrow$$ `REVENDEUR`.

  * **Modules & Entités** : `Warehouse` $$\rightarrow$$ `Entrepot`, `Product` $$\rightarrow$$ `Produit`, `Project` $$\rightarrow$$ `Projet`, `Household` $$\rightarrow$$ `Menage`, `Sale` $$\rightarrow$$ `Vente`, `Distribution` $$\rightarrow$$ `Distribution`, `Warranty` $$\rightarrow$$ `Garantie`, `Return` $$\rightarrow$$ `Retour`, `Scrap` $$\rightarrow$$ `Rebut`, `UsageFollowup` $$\rightarrow$$ `SuiviUsage`, `Alert` $$\rightarrow$$ `Alerte`.

  * **Attributs, Statuts & Filtres** : `status` $$\rightarrow$$ `statut`, `in_stock` $$\rightarrow$$ `en_stock`, `under_warranty` $$\rightarrow$$ `sous_garantie`, `validated` $$\rightarrow$$ `validee`, `not_validated` $$\rightarrow$$ `non_validee`, `paid` $$\rightarrow$$ `payee`, `free` $$\rightarrow$$ `gratuit`, `subsidized` $$\rightarrow$$ `subventionne`, `created_at` / `updated_at` et colonnes métier associées.

# fichiers concernés

* **Documentation & Référentiel** :

  * `docs/dictionnaire-attributs-fr.md` (ou fichier de référence dans `apps/api/src/common/constants/`) — table officielle de correspondance des rôles, tables, colonnes, enums et routes.

* **Codebase globale** :

  * `apps/api/src/**`, `apps/web/src/**`, `apps/mobile/src/**` — repérage de toutes les occurrences à migrer.

# critère d'acceptation

* \[ \] La liste complète des rôles, tables, colonnes, enums, DTOs et variables front-end en anglais est recensée sans oubli.

* \[ \] La table de correspondance Français métier est validée avant l'exécution des migrations de base de données.

# Titre : Tâche 10.2 - Base de données PostgreSQL : Migration des tables, colonnes et enums vers les noms français

# description

Cette tâche exécute la migration de schéma PostgreSQL afin de renommer l'ensemble des tables, colonnes, contraintes et types `ENUM` encore en anglais vers leurs équivalents français officiels (notamment `DONOR` $\rightarrow$ `BAILLEUR`, `MINISTRY` $\rightarrow$ `MINISTERE`, ainsi que les colonnes et statuts des autres modules), **sans aucune perte de données existantes**.

# taches technique

* **Création de la migration TypeORM de renommage (`ALTER TABLE`, `RENAME COLUMN`, `ALTER TYPE`)** :

  * Migrer les valeurs des enums de rôles et profils (`DONOR` $\rightarrow$ `BAILLEUR`, `MINISTRY` $\rightarrow$ `MINISTERE`, etc.) et mettre à jour les enregistrements existants dans la table `utilisateurs` / `users`.

  * Renommer les tables, colonnes, index et clés étrangères restés en anglais vers le français sur l'ensemble des modules conservés (Utilisateurs, Entrepôts, Lots, Produits, Projets, Ménages, Ventes, Distributions, Garanties, Retours, Rebuts, Suivi d'usage, Alertes).

  * Convertir les valeurs des enums de statuts et types (`PAID` $\rightarrow$ `PAYEE`, `ACTIVE` $\rightarrow$ `ACTIF`, `EXPIRED` $\rightarrow$ `EXPIREE`, etc.) de manière sûre et réversible (`up` / `down`).

* **Exécution et vérification du schéma** :

  * Exécuter `pnpm --filter api run typeorm migration:run -d src/database/data-source.ts`.

  * Vérifier via `schema:log` que le schéma PostgreSQL est 100 % synchronisé avec les entités TypeORM renommées.

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/database/migrations/` — migration PostgreSQL de renommage des enums, tables, colonnes et contraintes en français.

  * `apps/api/src/database/seeds/` — mise à jour des jeux de données initiaux (rôles `BAILLEUR`, `MINISTERE`, etc.).

# critère d'acceptation

* \[ \] La migration PostgreSQL s'exécute sans erreur et conserve toutes les données existantes.

* \[ \] Plus aucune valeur d'enum (`DONOR`, `MINISTRY`, etc.) ni nom de colonne/table métier en anglais ne subsiste en base de données.

# Titre : Tâche 10.3 - Backend API : Refactorisation des entités, enums, DTOs, guards et endpoints en français

# description

Cette tâche aligne l'intégralité du code Backend NestJS (`apps/api`) sur le schéma de base de données francisé : entités TypeORM, enums TypeScript, DTOs de validation, décorateurs de rôles (`@Roles('BAILLEUR', 'MINISTERE', ...)`), services et contrats de réponse JSON.

# taches technique

* **Mise à jour des entités et enums TypeORM** :

  * Renommer les enums et propriétés dans toutes les entités (`User`, `Entrepot`, `Lot`, `Produit`, `Projet`, `Menage`, `Vente`, `Distribution`, `Garantie`, `Retour`, `Rebut`, `SuiviUsageSAV`, `Alerte`) pour correspondre exactement aux noms français en base.

* **Mise à jour des contrôleurs, DTOs, services et guards** :

  * Remplacer `DONOR` par `BAILLEUR`, `MINISTRY` par `MINISTERE` et tous les autres identifiants anglais dans les guards d'autorisation, les filtres de requête (`query params`), les payloads de création/mise à jour et les réponses API.

  * Mettre à jour les tests unitaires et d'intégration (`*.spec.ts`) et vérifier la compilation avec `pnpm --filter api run build`.

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/modules/users/` & `apps/api/src/modules/auth/` — rôles `BAILLEUR`, `MINISTERE`, `RESPONSABLE_ENTREPRISE`, `AGENT_TERRAIN`, `REVENDEUR`.

  * `apps/api/src/modules/warehouses/`, `lots/`, `products/`, `projects/`, `menages/`, `sales/`, `distributions/`, `garanties/`, `sav/`, `reports/`, `alerts/` — entités, DTOs, contrôleurs et services francisés.

# critère d'acceptation

* \[ \] Tous les endpoints API acceptent et retournent exclusivement les attributs et rôles en français (`BAILLEUR`, `MINISTERE`, etc.).

* \[ \] Le build Backend (`pnpm --filter api run build`) et les tests passent sans erreur.

# Titre : Tâche 10.4 - Frontend Web & Mobile : Harmonisation des types, services, formulaires et libellés en français

# description

Cette tâche met à jour l'application Web (`apps/web`) et l'application Mobile (`apps/mobile`) afin d'consommer les nouveaux attributs et rôles français exposés par l'API (`BAILLEUR`, `MINISTERE`, statuts, propriétés d'objets) et d'éliminer tout terme anglais résiduel dans les types TypeScript, services, filtres et interfaces utilisateur.

# taches technique

* **Mise à jour des modèles, constantes et contrôle d'accès (`apps/web` & `apps/mobile`)** :

  * Remplacer `DONOR` $\rightarrow$ `BAILLEUR`, `MINISTRY` $\rightarrow$ `MINISTERE` et tous les enums/statuts anglais dans les types partagés, le stockage de session JWT, les guards de routes et les menus de navigation.

* **Mise à jour des services API, composants et formulaires** :

  * Adapter tous les appels Axios/Fetch, mappings de formulaires, colonnes de tableaux, graphiques et libellés d'affichage aux nouveaux noms d'attributs français sur l'ensemble des modules (Utilisateurs, Entrepôts, Lots, Produits, Projets, Ménages, Ventes, Distributions, Rapports Entreprise/Ministère, Garanties, SAV, Alertes).

* **Validation finale multi-applications** :

  * Vérifier par recherche globale l'absence de références résiduelles à `DONOR`, `MINISTRY` ou aux anciens attributs anglais, puis valider `pnpm --filter web run build` et `tsc --noEmit` sur `apps/mobile`.

# fichiers concernés

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/types/`, `apps/web/src/constants/`, `apps/web/src/services/`, `apps/web/src/routes/`, `apps/web/src/pages/`, `apps/web/src/components/`.

* **Application Mobile (`apps/mobile`)** :

  * `apps/mobile/src/types/`, `apps/mobile/src/services/`, `apps/mobile/src/navigation/`, `apps/mobile/src/screens/`.

# critère d'acceptation

* \[ \] Les rôles `BAILLEUR` et `MINISTERE` (ainsi que tous les autres modules et statuts) fonctionnent de bout en bout entre le Mobile, le Web, l'API et la base de données.

* \[ \] Aucun terme technique ou libellé anglais non voulu ne subsiste dans les écrans Web et Mobile, et les builds compilent sans erreur.