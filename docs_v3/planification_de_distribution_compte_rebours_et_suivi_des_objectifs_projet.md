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

---

# Titre : Tâche 1.2 - Multi-régions et quotas de foyers par région sur Projet, suivi des objectifs et filtrage de la section Ménages

# description

Cette tâche fait évoluer la création et le suivi des projets de distribution ainsi que la section **Ménages** :
1. **Projet multi-régions et quotas par région** : vérifier et garantir que lors de la création ou modification d'un projet de distribution, l'utilisateur peut sélectionner **plusieurs régions** simultanément et définir pour **chaque région sélectionnée** le **quota de foyers à distribuer** (ex. `2000 foyers` dans la région A, `1500 foyers` dans la région B). À chaque distribution validée, le compteur de la région concernée s'incrémente, se croise avec l'échéance temporelle (Tâche 1.1) et remonte dans le **rapport du Superadmin** si le quota n'est pas atteint.
2. **Filtrage avancé de la section Ménages** : permettre de filtrer les ménages par **région**, par **canal / type d'opération** (**Vente** ou **Distribution**) et par **statut de validation** (**Validée** ou **Non-validée**).

# taches technique

* **Étape 1 — Vérification et modélisation multi-régions + quotas par région (`Projet` & `ProjetRegion`)** :

  * Auditer l'entité `Projet` et le formulaire de création de projet pour vérifier le support de la sélection multiple de régions (`regions: Region[]` / relation `OneToMany` vers `ProjetRegion`).

  * Créer ou enrichir l'entité de liaison `ProjetRegion` (`projet_regions`) avec les colonnes :

    * `id` (`UUID`)

    * `projet_id` (`UUID`, `ManyToOne` vers `Projet`)

    * `region` (`string` ou `region_id` `UUID`)

    * `quota_foyers` (`int`, nombre de foyers cibles à distribuer dans cette région, ex. `2000`)

    * `foyers_distribues` (`int`, défaut `0`)

    * `taux_realisation` (`float`, calculé : `(foyers_distribues / quota_foyers) * 100`)

    * `quota_atteint` (`boolean`, défaut `false`)

  * Calculer automatiquement sur l'entité `Projet` le quota global (`sum(quota_foyers)`) et le total réalisé (`sum(foyers_distribues)`).

  * Mettre à jour `CreateProjectDto` et `UpdateProjectDto` pour valider le tableau `regions_quotas: Array<{ region: string; quota_foyers: number }>` (au moins une région sélectionnée et `quota_foyers > 0` pour chaque région).

* **Étape 2 — Compteur incrémental par région et vérification croisée (Quota + Date)** :

  * Dans `DistributionsService` (lors de l'enregistrement en ligne ou de la synchronisation hors-ligne), identifier la région du ménage bénéficiaire et incrémenter atomiquement `foyers_distribues` sur la ligne `ProjetRegion` correspondante.

  * Basculer `quota_atteint = true` sur la région dès que `foyers_distribues >= quota_foyers` (et sur le projet global lorsque toutes les régions ont atteint leur quota).

  * Croiser le quota avec la date limite (`date_fin_distribution`) :

    * Tant que `foyers_distribues < quota_foyers`, maintenir le compte à rebours actif (**Orange** à l'approche de l'échéance, **Rouge** une fois la date dépassée).

    * Si `foyers_distribues >= quota_foyers` avant `date_fin_distribution`, figer l'indicateur régional en **Vert** (`Quota atteint dans les délais`).

* **Étape 3 — Remontée automatique dans le Rapport du Superadmin** :

  * Enrichir l'endpoint `GET /api/v1/reports/superadmin/objectifs-distribution` (et l'export CSV/Excel/PDF) pour détailler **par projet et par région** les quotas non atteints : Projet, Région, Quota foyers cible, Foyers distribués, Écart restant, Taux %, Date limite et Statut couleur (**Orange** / **Rouge**).

* **Étape 4 — Filtrage avancé dans la section Ménages (`Menages` Backend & Web)** :

  * Ajouter/vérifier sur l'entité `Menage` (`menages`) les attributs nécessaires au filtrage :

    * `region` (ou `region_id`)

    * `canal_operation` / `type_operation` (`enum`: `'VENTE'`, `'DISTRIBUTION'`)

    * `statut_validation` (`enum`: `'VALIDEE'`, `'NON_VALIDEE'`)

  * Mettre à jour l'endpoint `GET /api/v1/menages` pour accepter les paramètres de requête combinables : `?region=...&type_operation=VENTE|DISTRIBUTION&statut=VALIDEE|NON_VALIDEE`.

  * Ajouter dans l'interface Web de la **section Ménages** (`MenagesPage.tsx`) une barre de filtres dédiée comprenant :

    * Sélecteur **Région**

    * Sélecteur **Type / Canal** (`Tous`, `Vente`, `Distribution`)

    * Sélecteur **Statut** (`Tous`, `Validée`, `Non-validée`)

* **Étape 5 — Interface Web Projet (Multi-sélection Régions & Quotas par Région)** :

  * Dans le formulaire de création/édition de projet (`ProjectsPage.tsx` / `ProjectFormModal.tsx`), vérifier et activer la **sélection multiple des régions**.

  * Pour chaque région cochée/sélectionnée, afficher dynamiquement un champ numérique obligatoire **« Quota de foyers à distribuer »** ainsi que le récapitulatif du quota total du projet.

  * Afficher sur la vue détail du projet l'avancement détaillé par région (`foyers_distribues / quota_foyers`) avec jauge de progression et badge couleur.

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/modules/projects/entities/project.entity.ts` & `projet-region.entity.ts` — relation multi-régions et stockage du `quota_foyers`, `foyers_distribues`, `quota_atteint` par région.

  * `apps/api/src/modules/projects/dto/create-project.dto.ts` & `update-project.dto.ts` — validation de la liste multi-régions et des quotas par région.

  * `apps/api/src/modules/distributions/distributions.service.ts` — incrémentation atomique du compteur par région et vérification croisée quota/date.

  * `apps/api/src/modules/menages/entities/menage.entity.ts`, `menages.controller.ts` & `menages.service.ts` — filtrage combiné par `region`, `type_operation` (`VENTE` / `DISTRIBUTION`) et `statut` (`VALIDEE` / `NON_VALIDEE`).

  * `apps/api/src/modules/reports/` (ou `dashboard/superadmin-report.service.ts`) — rapport Superadmin des quotas non atteints par projet et région.

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/pages/projects/ProjectsPage.tsx` (et composant formulaire de création/édition de projet) — multi-sélection des régions, saisie dynamique du quota de foyers par région et suivi d'avancement.

  * `apps/web/src/pages/menages/MenagesPage.tsx` (et `menages.api.ts`) — barre de filtres par **Région**, **Vente / Distribution** et **Validée / Non-validée**.

  * `apps/web/src/pages/admin/SuperadminReportPage.tsx` — tableau et export des quotas régionaux non atteints.

# critère d'acceptation

* \[ \] Lors de la création ou modification d'un projet de distribution, il est possible de sélectionner **plusieurs régions** et de saisir un **quota de foyers à distribuer** spécifique pour chacune d'elles.

* \[ \] Chaque distribution enregistrée incrémente le compteur de la région correspondante et met à jour l'état d'atteinte du quota croisé avec la date limite (Vert / Orange / Rouge).

* \[ \] Tout projet ou région dont le quota n'est pas atteint remonte automatiquement dans le rapport du Superadmin.

* \[ \] Dans la section **Ménages**, l'utilisateur peut filtrer la liste simultanément par **Région**, par **Vente ou Distribution**, et par statut **Validée ou Non-validée**.