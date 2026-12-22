# Titre : Tâche 8.1 - Backend API : Agrégation du Rapport Unifié (Vue Entreprise / Ventes vs Vue Ministère / Distributions)

# description

Cette tâche développe l'architecture backend permettant d'alimenter une **section Rapport unique** (et les blocs analytiques partagés des dashboards de supervision) dont le contenu s'adapte dynamiquement selon le filtre de vue sélectionné (**Entreprise** vs **Ministère**) ainsi que selon le rôle connecté :

* **Vue `ENTREPRISE` (Responsable d'entreprise / Superadmin)** : agrège exclusivement les indicateurs liés aux **ventes** (vente à revendeur, vente ménage par agent terrain, et vente revendeur vers un **client simple non enregistré en base de données** — la vente revendeur vers client final ne crée pas et ne rattache pas un ménage en base), le chiffre d'affaires encaissé, les ménages liés aux ventes et ceux avec `statut_vente = VALIDEE`, les comptes revendeurs créés, ainsi que les séries temporelles (2 LineCharts) et la répartition régionale (BarChart).

* **Vue `MINISTERE` (Ministère / Bailleur / Superadmin)** : agrège exclusivement les indicateurs liés aux **distributions** sur la totalité des distributions (**gratuites et subventionnées confondues**, sans filtre de type de subvention) : distributions effectuées, recettes déclarées (calculées automatiquement à partir des prix unitaires attribués à chaque foyer lors de l'enregistrement des **distributions subventionnées uniquement**), ménages totaux et ménages avec `statut_distribution = VALIDEE`, écart de distribution par rapport au quota projet, ainsi que les séries temporelles (2 LineCharts) et la comparaison régionale (BarChart).

# taches technique

* **Endpoint unifié `GET /api/v1/reports/unified`** :

  * Accepter le filtre `type_rapport` (`enum`: `'ENTREPRISE'`, `'MINISTERE'`) ainsi que les filtres dynamiques (`region`, `date_debut`, `date_fin`, `projet_id`, `entreprise_id`).

  * Appliquer le périmètre selon le rôle JWT : **Responsable Entreprise** (vue/données `ENTREPRISE`), **Ministère / Bailleur** (vue/données `MINISTERE`), **Superadmin** (bascule libre entre `ENTREPRISE` et `MINISTERE`).

* **Agrégation Vue `ENTREPRISE` (Côté Ventes)** :

  * Calculer les cartes KPI :

    * `ventes_effectuees` : total des ventes validées (incluant vente à revendeur, vente ménage par agent, et vente revendeur vers client simple non enregistré en base).

    * `chiffre_affaires_encaisse` : montant total payé sur les ventes.

    * `menages_total_vente` : nombre de ménages enregistrés dans le circuit de vente (hors client simple anonyme/non enregistré en base de la vente revendeur vers client final).

    * `menages_statut_vente_validee` : nombre de ménages avec `statut_vente = VALIDEE`.

    * `revendeurs_enregistres` : nombre de comptes revendeurs créés via le canal vente à revendeur.

  * Produire les données pour **2 LineCharts** (filtrables dynamiquement par région) :

    * **LineChart Ventes 1** : évolution temporelle du volume des ventes par canal (`Vente à revendeur`, `Vente ménage par agent`, `Vente revendeur vers client simple`).

    * **LineChart Ventes 2** : évolution temporelle de l'écoulement des ventes revendeurs (unités cédées aux revendeurs vs unités vendues aux clients simples / ménages).

  * Produire les données pour le **BarChart régional Ventes** (ventes effectuées et ménages `statut_vente = VALIDEE` par région) déclenchant le filtrage dynamique des KPIs et des 2 LineCharts.

* **Agrégation Vue `MINISTERE` (Côté Distributions — Gratuit + Subventionné réunis)** :

  * Calculer les cartes KPI sur la **totalité des distributions (gratuites et subventionnées confondues)** :

    * `distributions_effectuees` : volume total des distributions enregistrées (gratuites + subventionnées).

    * `recettes_declarees_subventionnees` : somme calculée automatiquement à partir du prix unitaire attribué à chaque foyer uniquement lors des **distributions subventionnées**.

    * `menages_total_distribution` : nombre total de ménages liés aux distributions.

    * `menages_statut_distribution_validee` : nombre de ménages avec `statut_distribution = VALIDEE`.

    * `ecart_distribution_quota` : écart (`quota_foyers - foyers_distribues`) et taux d'atteinte par rapport aux quotas du projet.

  * Produire les données pour **2 LineCharts** sur la totalité des distributions gratuites + subventionnées (filtrables dynamiquement par région) :

    * **LineChart Distributions 1** : progression cumulative des distributions effectuées (gratuit + subventionné) vs trajectoire cible du quota projet.

    * **LineChart Distributions 2** : rythme périodique d'enregistrement des distributions (gratuit + subventionné) sur la période.

  * Produire les données pour le **BarChart régional Distributions** (quota projet vs distributions effectuées gratuit+subventionné et écart par région) pilotant le filtrage dynamique des KPIs et des 2 LineCharts.

* **Export unifié (`GET /api/v1/reports/unified/export`)** :

  * Exporter en CSV / Excel / PDF les KPIs, séries et tableaux correspondant au filtre `ENTREPRISE` ou `MINISTERE` actif.

# fichiers concernés

* **Backend API (`apps/api`)** :

  * `apps/api/src/modules/reports/dto/unified-report-filter.dto.ts` — validation de `type_rapport` (`ENTREPRISE` | `MINISTERE`), `region`, `date_debut`, `date_fin`, `projet_id`, `entreprise_id`.

  * `apps/api/src/modules/reports/reports.controller.ts` — endpoints `GET /api/v1/reports/unified` et `GET /api/v1/reports/unified/export`.

  * `apps/api/src/modules/reports/reports.service.ts` — calcul des KPIs, des 2 LineCharts et du BarChart régional pour la vue `ENTREPRISE` (client simple non enregistré en base pour la vente revendeur vers client final) et pour la vue `MINISTERE` (totalité distributions gratuites + subventionnées, recettes déclarées sur distributions subventionnées uniquement).

# critère d'acceptation

* \[ \] La vente revendeur vers client final est traitée comme un client simple non enregistré en base de données (sans création/rattachement de ménage).

* \[ \] La vue `ENTREPRISE` retourne les KPIs ventes (`ventes_effectuees`, `chiffre_affaires_encaisse`, `menages_total_vente`, `menages_statut_vente_validee`, `revendeurs_enregistres`), les 2 LineCharts ventes et les données du BarChart régional.

* \[ \] La vue `MINISTERE` agrège la totalité des distributions (gratuites + subventionnées) et retourne `distributions_effectuees`, `recettes_declarees_subventionnees` (calcul auto sur distributions subventionnées uniquement), `menages_total_distribution`, `menages_statut_distribution_validee`, `ecart_distribution_quota`, les 2 LineCharts distributions et les données du BarChart régional.

# Titre : Tâche 8.2 - Interface Web : Section Rapport Unique (Filtrage Entreprise vs Ministère)

# description

Cette tâche conçoit la page unique de Rapport (`/admin/rapports`) dotée du filtre principal **`Entreprise` | `Ministère`** qui bascule tout le contenu affiché :

* **Vue `Entreprise` (Ventes)** : affiche les KPI cards ventes, les 2 LineCharts ventes et le BarChart régional interactif (avec prise en compte de la vente revendeur vers un client simple non enregistré en base).

* **Vue `Ministère` (Distributions)** : affiche sur la totalité des distributions (**gratuites + subventionnées confondues**, sans filtre de type de subvention) les KPI cards distributions (incluant les recettes déclarées calculées automatiquement sur les distributions subventionnées uniquement et l'écart par rapport au quota projet), les 2 LineCharts distributions et le BarChart régional interactif.

# taches technique

* **Barre de filtrage principale (`Entreprise` vs `Ministère`) & Filtrage régional dynamique** :

  * Placer en tête de `UnifiedReportsPage.tsx` le sélecteur **`Entreprise` | `Ministère`** permettant de basculer le contenu complet de la section Rapport.

  * Relier le filtre **Région** (et le clic sur une barre du **BarChart** régional) à la mise à jour dynamique des **KPI cards** et des **2 LineCharts** de la vue active.

* **Composant Vue `Entreprise` (`EnterpriseSalesReportView.tsx`)** :

  * Afficher les KPI cards : **Ventes effectuées**, **Recettes / CA ventes**, **Ménages (vente)**, **Ménages (`statut_vente = VALIDEE`)**, **Revendeurs enregistrés**.

  * Afficher les **2 LineCharts ventes** (évolution des ventes par canal incluant vente revendeur vers client simple non enregistré en base ; écoulement des revendeurs) et le **BarChart régional** interactif.

* **Composant Vue `Ministère` (`MinistryDistributionReportView.tsx`)** :

  * Afficher la totalité des distributions (**gratuites + subventionnées** confondues) dans les LineCharts et le BarChart sans filtre de type de subvention.

  * Afficher les KPI cards : **Distributions effectuées**, **Recettes déclarées** (calcul automatique des prix unitaires des foyers sur les distributions subventionnées uniquement), **Ménages (distribution)**, **Ménages (`statut_distribution = VALIDEE`)**, et **Écarts distribution vs quota projet**.

  * Afficher les **2 LineCharts distributions** (progression cumulative vs quota ; rythme périodique) et le **BarChart régional** interactif.

# fichiers concernés

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/pages/reports/UnifiedReportsPage.tsx` — section Rapport unique avec filtre `Entreprise` | `Ministère`, filtre régional dynamique et export.

  * `apps/web/src/components/reports/EnterpriseSalesReportView.tsx` — KPI cards, 2 LineCharts et BarChart régional côté Ventes.

  * `apps/web/src/components/reports/MinistryDistributionReportView.tsx` — KPI cards (dont recettes déclarées sur distributions subventionnées et écarts quota), 2 LineCharts et BarChart régional côté Distributions.

  * `apps/web/src/services/reports.service.ts` — appels API vers `GET /api/v1/reports/unified` et `GET /api/v1/reports/unified/export`.

# critère d'acceptation

* \[ \] La section Rapport unique bascule le contenu complet selon le filtre `Entreprise` vs `Ministère`.

* \[ \] Le filtrage par région (et le BarChart régional) met à jour dynamiquement les 2 LineCharts et les KPI cards de la vue active, sur la totalité des distributions gratuites et subventionnées côté Ministère.

* \[ \] Les recettes déclarées reflètent le calcul automatique des prix attribués aux foyers uniquement lors des distributions subventionnées.

# Titre : Tâche 8.3 - Interface Web : Dashboards et Cartographies dédiées (Responsable Entreprise vs Ministère / Bailleur)

# description

Cette tâche intègre les blocs analytiques partagés (KPI cards, 2 LineCharts, BarChart régional interactif) dans les tableaux de bord du **Responsable Entreprise** et du **Ministère / Bailleur**, chacun complété par sa cartographie dédiée :

* **Responsable Entreprise** : reprend les KPI cards, 2 LineCharts et BarChart régional côté Ventes, et ajoute sur son dashboard la cartographie : points de vente, positions des ménages liés aux ventes **uniquement avec `statut_vente = VALIDEE`** (avec filtre par région et compteur des ménages validés par région), et positions de chacun des revendeurs enregistrés dans le canal vente à revendeur.

* **Ministère / Bailleur** : reprend les KPI cards, 2 LineCharts et BarChart régional côté Distributions (totalité gratuit + subventionné, sans filtre de subvention sur les courbes/barres), et ajoute sur son dashboard la cartographie : positions des distributions enregistrées (avec filtre par région) et positions des ménages liés aux distributions **uniquement validées** (`statut_distribution = VALIDEE`, avec filtre par région).

# taches technique

* **Intégration des blocs analytiques partagés** :

  * Intégrer les KPI cards, les 2 LineCharts et le BarChart régional interactif (avec filtrage régional dynamique) dans les dashboards du **Responsable Entreprise** et du **Ministère / Bailleur**.

* **Dashboard & Cartographie `Responsable Entreprise` (`EnterpriseDashboardPage.tsx`)** :

  * Afficher sur la carte :

    * Les points de vente.

    * Les positions des ménages liés aux ventes **uniquement avec `statut_vente = VALIDEE`**, avec **filtre par région** et **compteur des ménages validés par région**.

    * Les positions de chacun des revendeurs enregistrés dans le canal vente à revendeur.

* **Dashboard & Cartographie `Ministère / Bailleur` (`MinistryDashboardPage.tsx`)** :

  * Afficher sur la carte :

    * Les positions des distributions enregistrées (gratuites + subventionnées) avec **filtre par région**.

    * Les positions des ménages liés aux distributions **uniquement validées** (`statut_distribution = VALIDEE`) avec **filtre par région**.

# fichiers concernés

* **Frontend Web (`apps/web`)** :

  * `apps/web/src/pages/dashboard/EnterpriseDashboardPage.tsx` — KPI cards, 2 LineCharts, BarChart régional et cartographie (points de vente, ménages `statut_vente = VALIDEE` filtrés par région avec compteur par région, revendeurs enregistrés).

  * `apps/web/src/pages/dashboard/MinistryDashboardPage.tsx` — KPI cards, 2 LineCharts, BarChart régional et cartographie (distributions enregistrées filtrées par région, ménages distribution validés filtrés par région).

  * `apps/web/src/services/reports.service.ts` — récupération des données analytiques et cartographiques filtrées par rôle et par région.

# critère d'acceptation

* \[ \] Les dashboards Responsable Entreprise et Ministère / Bailleur reprennent les KPI cards, les 2 LineCharts et le BarChart régional interactif.

* \[ \] La cartographie du Responsable Entreprise affiche les points de vente, uniquement les ménages de vente `statut_vente = VALIDEE` (avec filtre région et compteur par région) et la position de chaque revendeur enregistré.

* \[ \] La cartographie du Ministère / Bailleur affiche les distributions enregistrées et uniquement les ménages de distribution validés (`statut_distribution = VALIDEE`), chacun filtrable par région.