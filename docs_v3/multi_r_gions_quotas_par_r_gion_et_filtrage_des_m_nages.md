# Titre : Tâche 7.1 - Vérification et modélisation multi-régions et quotas de foyers par région sur Projet

# description
Cette tâche audite le modèle de données existant des projets de distribution et met en place la structure relationnelle permettant d'associer **plusieurs régions** à un même projet, tout en définissant pour chaque région sélectionnée un **quota cible de foyers à distribuer** (ex. `2000 foyers` sur une région). Elle prépare également les compteurs de réalisation par région et le calcul consolidé au niveau du projet.

# taches technique
- **Étape 0 — Audit de l'existant** :
  - Inspecter l'entité `Projet`, les migrations existantes et les DTOs (`CreateProjectDto`, `UpdateProjectDto`) pour vérifier comment les régions sont actuellement stockées (champ unique vs tableau/relation).
- **Étape 1 — Modélisation de l'entité `ProjetRegion` (`projet_regions`)** :
  - Créer ou enrichir la table de liaison `projet_regions` avec les colonnes :
    - `id` (`UUID`)
    - `projet_id` (`UUID`, `ManyToOne` vers `Projet` avec `onDelete: 'CASCADE'`)
    - `region` (`string` ou `region_id` `UUID`, contrainte d'unicité `(projet_id, region)`)
    - `quota_foyers` (`int`, nombre de foyers cibles à distribuer dans cette région)
    - `foyers_distribues` (`int`, défaut `0`)
    - `taux_realisation` (`float`, calculé : `(foyers_distribues / quota_foyers) * 100`)
    - `quota_atteint` (`boolean`, défaut `false`)
  - Exposer sur l'entité `Projet` la relation `OneToMany` vers `ProjetRegion` ainsi que les propriétés consolidées (`quota_total_foyers`, `total_foyers_distribues`).
- **Étape 2 — Validation API et Migration** :
  - Mettre à jour `CreateProjectDto` et `UpdateProjectDto` pour accepter et valider le tableau `regions_quotas: Array<{ region: string; quota_foyers: number }>` (au moins une région requise, pas de région en doublon, `quota_foyers > 0`).
  - Générer et exécuter la migration PostgreSQL correspondante.

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/projects/entities/project.entity.ts` — relation `OneToMany` vers `ProjetRegion` et accesseurs consolidés.
  - `apps/api/src/modules/projects/entities/projet-region.entity.ts` — entité `ProjetRegion` portant `quota_foyers`, `foyers_distribues` et `quota_atteint`.
  - `apps/api/src/modules/projects/dto/create-project.dto.ts` & `update-project.dto.ts` — validation stricte du tableau multi-régions et des quotas associés.
  - `apps/api/src/modules/projects/projects.service.ts` — persistance transactionnelle du projet et de ses quotas régionaux.
  - `apps/api/src/database/migrations/` — migration PostgreSQL créant/mettant à jour la table `projet_regions`.

# critère d'acceptation
- [ ] Un projet peut enregistrer plusieurs régions distinctes simultanément en base de données.
- [ ] Chaque région associée à un projet possède son propre `quota_foyers` strictement positif.
- [ ] L'API rejette toute création de projet sans région ou avec un quota nul/négatif.

---

# Titre : Tâche 7.2 - Interface Web : Formulaire de création/édition de projet multi-régions et saisie des quotas

# description
Cette tâche vérifie et met à jour le formulaire Web de création et d'édition d'un projet de distribution afin de permettre la **sélection multiple de régions** et d'afficher dynamiquement, pour chaque région sélectionnée, un champ permettant de définir le **quota de foyers à distribuer**.

# taches technique
- **Vérification et mise à jour du sélecteur de régions** :
  - Inspecter le formulaire existant dans `ProjectsPage.tsx` (ou `ProjectFormModal.tsx`) et remplacer tout sélecteur simple par un composant **multi-sélection de régions** (cases à cocher, tags ou multi-select).
- **Saisie dynamique des quotas par région** :
  - Dès qu'une région est sélectionnée, afficher une ligne dédiée dans le formulaire avec le nom de la région et un champ numérique obligatoire **« Quota de foyers à distribuer »** (ex. `2000`).
  - Afficher en temps réel la somme globale des quotas saisis (`Total foyers cibles du projet`).
  - Lors de l'édition d'un projet existant, pré-remplir les régions déjà associées et leurs quotas respectifs.
- **Visualisation détaillée par région** :
  - Afficher dans la liste ou la fiche détail du projet la répartition par région (`foyers_distribues / quota_foyers`) avec barre de progression.

# fichiers concernés
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/projects/ProjectsPage.tsx` (et composant modal/formulaire projet) — multi-sélection des régions, champs dynamiques de quota par région et affichage de l'avancement.
  - `apps/web/src/services/projects.service.ts` — typage et envoi du payload `regions_quotas` vers l'API.

# critère d'acceptation
- [ ] Lors de la création d'un projet, l'utilisateur peut sélectionner plusieurs régions.
- [ ] Chaque région sélectionnée dispose de son champ dédié pour saisir le nombre de foyers à distribuer.
- [ ] Le formulaire bloque la soumission si une région sélectionnée n'a pas de quota renseigné et affiche correctement le total consolidé.

---

# Titre : Tâche 7.3 - Compteur incrémental par région, vérification croisée avec les délais et rapport Superadmin

# description
Cette tâche relie chaque enregistrement de distribution au suivi des quotas régionaux et temporels du projet. À chaque distribution validée, le système incrémente automatiquement `foyers_distribues` sur la région concernée, vérifie l'avancement par rapport à la date limite de distribution (Vert / Orange / Rouge), et fait remonter automatiquement dans le **rapport du Superadmin** tout projet ou région dont le quota n'est pas atteint.

# taches technique
- **Incrémentation atomique lors de la distribution** :
  - Dans `DistributionsService` (en ligne et lors de la synchronisation hors-ligne), identifier la région du ménage bénéficiaire et incrémenter atomiquement `foyers_distribues` sur l'enregistrement `ProjetRegion` correspondant.
  - Basculer `quota_atteint = true` dès que `foyers_distribues >= quota_foyers`.
- **Vérification croisée Quota + Compte à rebours** :
  - Croiser en permanence le taux d'atteinte du quota régional avec `date_fin_distribution` :
    - **Vert** : dans les temps ou quota atteint à 100 % avant l'échéance.
    - **Orange** : échéance proche et `foyers_distribues < quota_foyers`.
    - **Rouge** : date limite dépassée avec `foyers_distribues < quota_foyers`.
- **Rapport Superadmin des quotas non atteints** :
  - Créer/enrichir l'endpoint `GET /api/v1/reports/superadmin/objectifs-distribution` et la vue Web `SuperadminReportPage.tsx` pour lister automatiquement tous les projets et régions dont le quota n'est pas atteint (avec cible, réalisé, écart restant, taux %, date limite, statut couleur et export CSV/Excel).

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/distributions/distributions.service.ts` — incrémentation transactionnelle de `foyers_distribues` par région et mise à jour de `quota_atteint`.
  - `apps/api/src/modules/projects/projects.service.ts` — calcul du statut couleur croisant quota régional et échéance.
  - `apps/api/src/modules/reports/` (ou `dashboard/superadmin-report.service.ts`) — extraction et export des quotas régionaux non atteints.
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/admin/SuperadminReportPage.tsx` (ou `DashboardSuperadminPage.tsx`) — tableau de suivi des quotas non atteints par projet/région avec alertes Orange/Rouge.

# critère d'acceptation
- [ ] Chaque enregistrement de distribution incrémente immédiatement le compteur `foyers_distribues` de la région correspondante.
- [ ] Si le quota régional n'est pas atteint à l'approche ou au dépassement de la date limite, le statut bascule respectivement en Orange puis en Rouge.
- [ ] Tous les projets et régions n'ayant pas atteint leur quota figurent automatiquement dans le rapport du Superadmin.

---

# Titre : Tâche 7.4 - Section Ménages : Filtrage combiné par Région, Canal (Vente / Distribution) et Statut (Validée / Non-validée)

# description
Cette tâche enrichit le module **Ménages** (Backend API et Interface Web) afin de permettre une recherche et un filtrage multicritère précis sur l'ensemble des ménages enregistrés : par **région**, par **canal d'opération** (**Vente** ou **Distribution**) et par **statut de validation** (**Validée** ou **Non-validée**).

# taches technique
- **Backend API (`Menage` & `GET /api/v1/menages`)** :
  - Vérifier ou ajouter sur l'entité `Menage` (`menages`) et ses relations les champs indexés :
    - `region` (string ou `region_id`)
    - `type_operation` / `canal` (`enum`: `'VENTE'`, `'DISTRIBUTION'`)
    - `statut_validation` (`enum`: `'VALIDEE'`, `'NON_VALIDEE'`)
  - Mettre à jour `MenagesController` et `MenagesService` pour supporter le filtrage combiné via query params : `GET /api/v1/menages?region=...&type_operation=VENTE|DISTRIBUTION&statut=VALIDEE|NON_VALIDEE` (avec pagination et compteurs par filtre).
- **Frontend Web (`MenagesPage.tsx`)** :
  - Intégrer une barre de filtres dédiée en haut de la liste des ménages comprenant :
    - Filtre **Région** (`Toutes les régions` + liste des régions)
    - Filtre **Type d'opération** (`Tous`, `Vente`, `Distribution`)
    - Filtre **Statut** (`Tous`, `Validée`, `Non-validée`)
  - Afficher des badges visuels distincts dans le tableau pour la région, le canal (`Vente` vs `Distribution`) et le statut (`Validée` vs `Non-validée`), ainsi qu'un bouton « Réinitialiser les filtres ».

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/menages/entities/menage.entity.ts` — champs et index sur `region`, `type_operation` (`VENTE` / `DISTRIBUTION`) et `statut_validation` (`VALIDEE` / `NON_VALIDEE`).
  - `apps/api/src/modules/menages/dto/filter-menages.dto.ts` — validation des paramètres de filtrage.
  - `apps/api/src/modules/menages/menages.controller.ts` & `menages.service.ts` — requête filtrée combinée.
  - `apps/api/src/database/migrations/` — migration PostgreSQL ajoutant les colonnes/index manquants sur `menages`.
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/menages/MenagesPage.tsx` — barre de filtres (Région, Vente/Distribution, Validée/Non-validée) et affichage en tableau.
  - `apps/web/src/services/menages.api.ts` — transmission des paramètres de filtre à l'API.

# critère d'acceptation
- [ ] L'utilisateur peut filtrer les ménages par **Région**.
- [ ] L'utilisateur peut filtrer les ménages par **Vente** ou **Distribution**.
- [ ] L'utilisateur peut filtrer les ménages par statut **Validée** ou **Non-validée**.
- [ ] Les trois filtres fonctionnent individuellement et de manière combinée avec mise à jour immédiate de la liste.