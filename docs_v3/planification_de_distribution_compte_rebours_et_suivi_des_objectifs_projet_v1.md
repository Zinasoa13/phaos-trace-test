# Titre : Tâche 1.1 - Vérification et modélisation des dates de distribution (début/fin/prévue) et du compte à rebours (Vert / Orange / Rouge)

# description

Cette tâche commence par auditer le schéma de données et les formulaires existants (Projet, Campagne, Distribution) afin de vérifier l'existence éventuelle d'une date prévue ou fenêtre de distribution (`date_debut_distribution`, `date_fin_distribution` / `date_prevue_distribution`). Si ces champs n'existent pas, elle les crée de bout en bout et implémente le moteur de compte à rebours et d'alerte visuelle (Vert, Orange, Rouge) permettant de détecter immédiatement si l'enregistrement d'une distribution approche de son échéance ou est en retard par rapport à la fenêtre prévue.

# taches technique

* **Étape 0 — Audit et vérification de l'existant** :

  * Inspecter les entités TypeORM/Prisma (`Projet`, `Distribution`, `Menage`), les migrations et les DTOs de création/édition de projet pour confirmer la présence ou l'absence des champs de dates de distribution.

  * Inspecter les écrans Web (`ProjectsPage`, formulaire de création/édition de projet) pour vérifier si des dates de début/fin de distribution sont déjà saisies.

* **Étape 1 — Modélisation Backend & Base de données (si absent)** :

  * Ajouter sur l'entité `Projet` (ou `ProjetRegion`) les colonnes :

    * `date_debut_distribution` (`timestamptz`, nullable ou obligatoire selon paramétrage)

    * `date_fin_distribution` (`timestamptz`, date limite / prévue de fin de distribution)

    * `statut_delai` (`enum`: `'A_TEMPS'` \[Vert\], `'APPROCHE_ECHEANCE'` \[Orange\], `'EN_RETARD'` \[Rouge\])

  * Générer et appliquer la migration de base de données correspondante et mettre à jour les DTOs `CreateProjectDto` / `UpdateProjectDto`.

* **Étape 2 — Moteur de calcul du compte à rebours et règles de couleur (Backend & Frontend)** :

  * Implémenter la fonction de calcul temporel et d'état :

    * **Vert (`A_TEMPS`)** : la date actuelle est dans les temps (ou l'objectif de distribution est déjà atteint à 100 % avant la date de fin).

    * **Orange (`APPROCHE_ECHEANCE`)** : la date limite (`date_fin_distribution`) approche (ex. temps restant $\le 20\%$ de la durée totale ou $\le 3$ jours) et la distribution n'est pas encore finalisée.

    * **Rouge (`EN_RETARD`)** :

      * La date actuelle dépasse `date_fin_distribution` sans que les distributions prévues soient enregistrées, **OU**

      * L'enregistrement d'une distribution n'a pas été effectué dans l'intervalle `[date_debut_distribution, date_fin_distribution]` (hors fenêtre temporelle).

  * Exposer dans l'API `GET /api/v1/projets` le compte à rebours formaté (jours/heures restants ou jours de retard) et le code couleur calculé.

* **Étape 3 — Interface Web (Formulaire Projet & Badge Compte à Rebours)** :

  * Ajouter les champs `Date de début de distribution` et `Date de fin prévue de distribution` dans le formulaire de création/modification de projet.

  * Créer un composant visuel `CountdownBadge` affichant le compte à rebours en temps réel avec code couleur explicite (**Vert**, **Orange**, **Rouge**) sur la liste et le détail des projets.

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/modules/projects/entities/project.entity.ts` — audit et ajout des colonnes `date_debut_distribution`, `date_fin_distribution`.

  * `apps/api/src/modules/projects/dto/create-project.dto.ts` & `update-project.dto.ts` — validation des dates (cohérence `date_fin >= date_debut`).

  * `apps/api/src/modules/projects/projects.service.ts` — calcul du compte à rebours, détection des enregistrements hors délai et attribution du statut couleur (Vert/Orange/Rouge).

  * `apps/api/src/modules/distributions/distributions.service.ts` — vérification horodatée de la fenêtre `[date_debut, date_fin]` lors de chaque enregistrement de distribution.

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/pages/projects/ProjectsPage.tsx` (et formulaire de création/édition de projet) — ajout des sélecteurs de dates et affichage du compte à rebours.

  * `apps/web/src/components/common/DistributionCountdownBadge.tsx` — composant d'affichage Vert / Orange / Rouge avec temps restant ou retard.

# critère d'acceptation

* \[ \] L'audit confirme l'état de l'existant et le schéma de base de données intègre les dates de début et de fin prévue de distribution.

* \[ \] Le formulaire de création/modification de projet permet de définir la période de distribution.

* \[ \] Le compte à rebours affiche dynamiquement **Vert** (dans les temps / terminé), **Orange** (échéance proche et distribution incomplète) et **Rouge** (échéance dépassée ou distribution non enregistrée dans le laps de temps prévu).

* \[ \] Toute distribution enregistrée en dehors du créneau `[date_debut_distribution, date_fin_distribution]` est signalée en retard (**Rouge**).

# Titre : Tâche 1.2 - Gestion des objectifs quantitatifs par projet/région, compteur incrémental et rapport Superadmin

# description

Cette tâche ajoute la notion d'**objectif de distribution** au sein d'un projet (par exemple : `2000 foyers à distribuer` sur une région donnée). À chaque enregistrement de distribution validé, le système incrémente automatiquement le compteur de réalisation (`foyers_distribues`), recalcule le taux d'avancement et croise simultanément ce taux avec l'échéance temporelle (Tâche 1.1). Si l'objectif n'est pas atteint dans le délai imparti, le projet/région bascule en anomalie de performance et remonte automatiquement dans le **rapport du Superadmin**.

# taches technique

* **Étape 1 — Modélisation de l'objectif par projet / région** :

  * Ajouter sur l'entité `Projet` (et/ou la table de liaison `projet_regions` pour une granularité par région) les colonnes :

    * `objectif_foyers` (`int`, ex. `2000`, obligatoire ou paramétrable à la création du projet)

    * `foyers_distribues` (`int`, défaut `0`)

    * `taux_realisation` (`float`, calculé : `(foyers_distribues / objectif_foyers) * 100`)

    * `objectif_atteint` (`boolean`, défaut `false`)

  * Générer la migration PostgreSQL correspondante et mettre à jour les DTOs de création/modification de projet.

* **Étape 2 — Compteur incrémental temps réel et vérification croisée (Quantité + Date)** :

  * Dans `DistributionsService` (lors de l'enregistrement en ligne ou du rejeu de la file hors-ligne), incrémenter atomiquement `foyers_distribues` sur le projet et la région concernés.

  * Mettre à jour `objectif_atteint = true` dès que `foyers_distribues >= objectif_foyers`.

  * Combiner le suivi quantitatif et temporel :

    * Tant que `foyers_distribues < objectif_foyers`, maintenir le contrôle actif du compte à rebours (passage en **Orange** à l'approche de `date_fin_distribution`, puis **Rouge** dès que `now() > date_fin_distribution`).

    * Si `foyers_distribues >= objectif_foyers` avant `date_fin_distribution`, figer l'état en **Vert** (`Objectif atteint dans les délais`).

* **Étape 3 — Remontée automatique dans le Rapport du Superadmin** :

  * Créer/enrichir l'endpoint `GET /api/v1/reports/superadmin/objectifs-distribution` (ainsi que l'export PDF/Excel/CSV du rapport Superadmin).

  * Lister systématiquement tous les projets/régions dont l'**objectif n'est pas atteint** (en distinguant ceux **en cours dans les temps**, ceux **à risque / Orange** et ceux **en échec / Rouge** après dépassement de la date de fin) avec : nom du projet, région, objectif cible (ex. `2000`), réalisé actuel, écart restant, taux %, date limite et statut couleur.

* **Étape 4 — Interface Web (Saisie Objectif & Rapport Superadmin)** :

  * Ajouter le champ **Objectif (nombre de foyers à distribuer)** (global et/ou par région sélectionnée) dans le formulaire de création/édition de projet.

  * Afficher une barre de progression (`foyers_distribues / objectif_foyers`) couplée au badge compte à rebours sur le tableau de bord et la page Projets.

  * Intégrer la section dédiée **« Suivi des objectifs non atteints »** dans le rapport Superadmin avec filtres par région, projet et statut couleur (Orange/Rouge).

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/modules/projects/entities/project.entity.ts` (et `projet-region.entity.ts` le cas échéant) — ajout de `objectif_foyers`, `foyers_distribues`, `objectif_atteint`.

  * `apps/api/src/modules/projects/dto/create-project.dto.ts` & `update-project.dto.ts` — validation de l'objectif numérique (`> 0`).

  * `apps/api/src/modules/distributions/distributions.service.ts` — incrémentation transactionnelle du compteur à chaque distribution validée et vérification date/objectif.

  * `apps/api/src/modules/reports/` (ou `dashboard/superadmin-report.service.ts`) — extraction des objectifs non atteints et génération du rapport Superadmin.

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/pages/projects/ProjectsPage.tsx` (et formulaire projet) — champ de saisie de l'objectif foyers (global et par région) et jauge d'avancement.

  * `apps/web/src/pages/admin/SuperadminReportPage.tsx` (ou `DashboardSuperadminPage.tsx`) — tableau et export des projets/régions dont l'objectif n'est pas atteint avec alertes Orange/Rouge.

# critère d'acceptation

* \[ \] Lors de la création ou modification d'un projet, il est possible de définir un objectif quantitatif (ex. `2000 foyers`) global ou par région.

* \[ \] Chaque enregistrement de distribution incrémente automatiquement le compteur `foyers_distribues` et recalcule le pourcentage d'avancement.

* \[ \] Le système croise en permanence le compteur avec la date limite : si l'objectif n'est pas atteint à l'approche de l'échéance il passe en **Orange**, et si la date est dépassée sans atteindre l'objectif il passe en **Rouge**.

* \[ \] Tout projet ou région dont l'objectif n'est pas atteint figure automatiquement dans le rapport du Superadmin avec le détail de l'écart et le statut de retard.