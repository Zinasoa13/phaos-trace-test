# Titre : Tâche 9.1 - Audit, nettoyage complet et mise à jour de la base de données (Commande, Expédition, Livraison et Transfert)

# description

Cette tâche réalise un audit systématique sur l'ensemble du monorepo **PHAOS TRACE** (`apps/api`, `apps/web`, `apps/mobile`) et exécute la **mise à jour de la base de données PostgreSQL** afin de vérifier que les fonctionnalités obsolètes de **Commande**, **Expédition**, **Livraison** et **Transfert** (ainsi que tout contrôle d'inventaire associé) ont été intégralement supprimées et qu'aucune trace résiduelle (tables, colonnes, enums, entités, contrôleurs, routes, écrans, menus, DTOs, événements ou appels API) ne subsiste dans le projet.

# taches technique

* **Audit et nettoyage Backend API (`apps/api`)** :

  * Rechercher et supprimer tout dossier, module, contrôleur, service, DTO ou entité lié à `commande`, `expedition`, `livraison`, `transfert` et `controle_inventaire` (`apps/api/src/modules/`).

  * Vérifier `AppModule` (`apps/api/src/app.module.ts`) et `data-source.ts` pour s'assurer qu'aucun module ou entité supprimé n'y est encore importé.

  * Nettoyer les relations inverses (`@OneToMany`, `@ManyToOne`), colonnes et statuts résiduels sur les entités conservées (`Produit`, `CodeQR`, `Entrepot`, `User`, `AlerteAnomalie`, `PiecePreuve`, `Retour`, `Rebut`).

  * Supprimer les listeners d'événements, tâches cron ou méthodes de synchronisation Dolibarr liés aux commandes, expéditions, livraisons ou transferts.

  * Vérifier par recherche globale (`grep` / recherche IDE) l'absence de toute référence à `commande`, `expedition`, `livraison`, `transfert` dans `apps/api/src/`.

* **Mise à jour de la Base de données & Exécution des Migrations (`apps/api/src/database`)** :

  * Générer/créer la migration TypeORM dédiée (`migration:create`) mettant à jour le schéma PostgreSQL :

    * Supprimer dans l'ordre des dépendances les clés étrangères (`DROP CONSTRAINT IF EXISTS`) et index pointant vers les tables obsolètes.

    * Supprimer les tables obsolètes (`commande_produits`, `commandes`, `expedition_produits`, `expeditions`, `livraisons`, `transfert_produits_recus`, `transfert_produits`, `transferts`, `controles_inventaire_produits`, `controles_inventaire`).

    * Supprimer les colonnes et contraintes résiduelles sur les tables conservées (`produits`, `codes_qr`, `entrepots`, `retours`, `rebuts`, `alertes_anomalies`).

    * Nettoyer les types `ENUM` PostgreSQL inutilisés (`DROP TYPE IF EXISTS`).

  * Exécuter la migration sur la base de données (`pnpm --filter api run typeorm migration:run -d src/database/data-source.ts`) et vérifier qu'aucune désynchronisation de schéma ne subsiste (`schema:log`).

  * Exécuter `pnpm --filter api run build` et `pnpm --filter api run test` pour confirmer l'absence d'erreurs de compilation ou d'injection de dépendances NestJS.

* **Audit et nettoyage Frontend Web (`apps/web`)** :

  * Supprimer toutes les pages, modales, composants et services API liés aux commandes, expéditions, livraisons et transferts (`OrdersManagementPage`, `ExpeditionsReconciliationPage`, `TransfertsPage`, etc.).

  * Vérifier le routeur (`apps/web/src/routes/`) et la navigation latérale (`Sidebar.tsx`) pour confirmer qu'aucune route ni aucun lien de menu mort ne subsiste.

  * Nettoyer les types TypeScript, constantes, traductions et filtres mentionnant ces modules.

  * Exécuter `pnpm --filter web run build` pour valider la compilation sans erreur.

* **Audit et nettoyage Application Mobile (`apps/mobile`)** :

  * Supprimer tous les écrans, formulaires, services API et entrées de file hors-ligne liés aux commandes, expéditions (`ExpeditionDepartScreen`, `ExpeditionLivraisonScreen`), livraisons et transferts.

  * Vérifier les navigateurs (`apps/mobile/src/navigation/`) et les menus d'accueil de l'Agent terrain simple (**PHAOS**) et du **Revendeur** pour confirmer que seuls les flux actifs (**Activation**, **Distribution**, **Vente**, **SAV : Retour / Rebut / Suivi d'usage**) sont accessibles.

  * Vérifier la compilation TypeScript de `apps/mobile` (`tsc --noEmit`).

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/app.module.ts` — retrait des imports de modules obsolètes.

  * `apps/api/src/modules/` — suppression des répertoires/fichiers `commandes/`, `expeditions/`, `livraisons/`, `transferts/` et nettoyage des relations dans `products/`, `warehouses/`, `sav/`, `dolibarr/`.

  * `apps/api/src/database/data-source.ts` & `apps/api/src/database/migrations/` — création et exécution de la migration PostgreSQL de suppression des tables, colonnes, contraintes et enums obsolètes.

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/pages/` & `apps/web/src/components/` — suppression des vues et composants Commande, Expédition, Livraison, Transfert.

  * `apps/web/src/routes/` & `apps/web/src/components/layout/Sidebar.tsx` — nettoyage des routes et menus.

  * `apps/web/src/services/` — suppression des clients API obsolètes.

* **Application Mobile (`apps/mobile`)** :

  * `apps/mobile/src/screens/` & `apps/mobile/src/navigation/` — suppression des écrans et routes mobiles obsolètes.

  * `apps/mobile/src/services/` — nettoyage des appels API et du stockage local/hors-ligne associé.

# critère d'acceptation

* \[ \] La migration PostgreSQL de mise à jour de la base de données est créée et exécutée avec succès (`migration:run`), supprimant toutes les tables, colonnes, contraintes et enums liés à **Commande**, **Expédition**, **Livraison** et **Transfert**.

* \[ \] Une recherche globale sur `apps/api`, `apps/web` et `apps/mobile` confirme qu'aucun module, route, écran, service ou composant lié à ces fonctionnalités ne subsiste dans le code actif.

* \[ \] Les menus Web et Mobile n'affichent aucune entrée morte ou obsolète liée à ces quatre fonctionnalités.

* \[ \] Les builds et vérifications TypeScript de `apps/api`, `apps/web` et `apps/mobile` passent à 100 % sans erreur et le serveur démarre sans incohérence avec la base de données.