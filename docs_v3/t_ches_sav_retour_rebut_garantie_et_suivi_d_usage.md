# Titre : Tâche 4.1 - Modélisation de l'entité Retour SAV (mouvement indépendant)

# description
Cette tâche met en place le modèle de données du flux SAV de Retour de produit comme un mouvement autonome et indépendant de la vente et de la distribution. L'entité enregistre directement l'équipement retourné, l'agent terrain simple (**PHAOS**) à l'origine de l'enregistrement, le motif du retour, l'entrepôt de réintégration, les coordonnées GPS, l'horodatage, les pièces de preuve et l'impact sur le stock.

# taches technique
- Créer l'entité TypeORM `Retour` avec colonnes `id` (UUID), `produit_id` (UUID, ManyToOne vers Produit), `agent_id` (UUID, agent terrain simple **PHAOS**), `motif` (text), `latitude` (float), `longitude` (float), `date_retour` (timestamptz), `entrepot_id` (UUID)
- Définir la relation avec `PiecePreuve` pour associer les photographies constatant l'état du produit retourné
- Créer la migration de base de données PostgreSQL correspondante avec index sur `produit_id` et `entrepot_id`
- Écrire le DTO de validation `CreateReturnDto` avec validation obligatoire du produit/numéro de série, du motif et de l'entrepôt de réintégration (sans dépendance à une vente ou une distribution)

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/sav/entities/retour.entity.ts` — définition de l'entité TypeORM `Retour` indépendante de la vente et de la distribution, avec relations vers `Produit` et `PiecePreuve`.
  - `apps/api/src/modules/sav/dto/create-return.dto.ts` — DTO de validation (`produit_id` / `numero_serie`, `motif`, `entrepot_id`, `latitude`, `longitude`).
  - `apps/api/src/database/migrations/` — migration PostgreSQL créant la table `retours` avec index sur `produit_id` et `entrepot_id`.

# critère d'acceptation
- [ ] La table `retours` est créée avec succès en base de données sans dépendance obligatoire à la vente ou à la distribution
- [ ] Le lien avec le produit, l'entrepôt de réintégration et les photos de preuve est assuré
- [ ] Les contraintes d'intégrité interdisent la saisie d'un retour sans motif ou sans produit identifié

---

# Titre : Tâche 4.2 - Application Mobile : Canal Retour SAV pour Agent terrain simple (PHAOS)

# description
Cette tâche développe le flux mobile du canal Retour SAV. Ce canal est exclusivement accessible à l'**Agent terrain simple (PHAOS)**. L'agent terrain enregistre simplement le retour du produit : il sélectionne le produit (par scan QR ou saisie du numéro de série), renseigne le motif, téléverse les photos et valide avec capture GPS automatique.

# taches technique
- Développer l'écran mobile `RetourProduitScreen.tsx` sur l'application React Native
- Restreindre l'accès au canal Retour uniquement à l'**Agent terrain simple (PHAOS)**
- Intégrer la sélection du produit via lecteur de QR code ou recherche par numéro de série
- Proposer le champ texte obligatoire du motif de retour (sans rattachement obligatoire à une vente ou une distribution)
- Intégrer la capture photo obligatoire (caméra ou galerie) attestant de l'état physique du matériel
- Collecter automatiquement les coordonnées GPS certifiées au moment du clic sur Valider

# fichiers concernés
- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/sav/RetourProduitScreen.tsx` — écran d'enregistrement direct de retour produit avec scan QR/série, motif, photos et GPS automatique.
  - `apps/mobile/src/navigation/` — exposition du canal Retour uniquement à l'Agent terrain simple (**PHAOS**).
  - `apps/mobile/src/services/sav.api.ts` — appel multipart vers `POST /api/v1/sav/retours` (avec gestion file hors-ligne si applicable).

# critère d'acceptation
- [ ] Seul l'Agent terrain simple (**PHAOS**) peut accéder et enregistrer un retour produit
- [ ] Le numéro de série du produit retourné est obligatoirement vérifié contre la base
- [ ] Le motif de retour et les photos justificatives sont obligatoires avant validation
- [ ] La position GPS est automatiquement enregistrée sans saisie manuelle

---

# Titre : Tâche 4.3 - Moteur de recalcul de stock et remise en service SYSTEME PHAOS : Section Retour

# description
Cette tâche implémente le moteur backend de traitement du retour produit comme un mouvement autonome. Dès validation du formulaire mobile par l'Agent terrain simple (**PHAOS**), le système vérifie ses droits (`AGENT_TERRAIN` — **PHAOS**), enregistre les coordonnées GPS, horodate l'action, l'historise dans la section Retour, recalcule le stock de l'entrepôt d'accueil par une entrée en stock (+1) et bascule le statut du QR code et du produit à En stock.

# taches technique
- Développer le contrôleur REST `POST /api/v1/sav/retours` protégé par les guards de rôle (`AGENT_TERRAIN` — **PHAOS** uniquement) et acceptant le payload multipart
- Dans `RetoursService`, exécuter la transaction atomique TypeORM :
  - Enregistrer la fiche de retour indépendante avec GPS et horodatage certifié
  - Recalculer le stock de l'entrepôt de destination en appliquant une entrée en stock (`stock_disponible += 1`)
  - Basculer `statut_stock` du produit à `en_stock` et statut du `CodeQR` à `active` / `en_stock`
  - Enlever tout verrouillage éventuel lié à un litige antérieur
- Historiser l'opération dans la section d'audit Retour
- Émettre l'événement interne `sav.retour.effectue` pour actualiser les métriques de stock en temps réel

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/sav/retours.controller.ts` — endpoint REST `POST /api/v1/sav/retours` avec `FilesInterceptor` et contrôle d'accès restreint à l'Agent terrain simple (**PHAOS**).
  - `apps/api/src/modules/sav/retours.service.ts` — transaction atomique de création du retour, entrée en stock (+1), réactivation du QR et émission d'événement.
  - `apps/api/src/modules/sav/sav.module.ts` — enregistrement des entités, services et listeners d'événements SAV.

# critère d'acceptation
- [ ] L'API rejette toute tentative d'enregistrement de retour provenant d'un compte non habilité (ex. Revendeur)
- [ ] Le produit et son QR code réintègrent immédiatement le statut officiel En stock
- [ ] Le stock disponible de l'entrepôt récepteur est automatiquement incrémenté de l'unité retournée
- [ ] L'historique complet du retour (date, agent, motif, GPS, photos) est consigné dans la section Retour

---

# Titre : Tâche 5.1 - Modélisation de l'entité Rebut SAV et déclassement de matériel

# description
Cette tâche conçoit le schéma de données pour le traitement des rebuts de produits défaillants ou irréparables comme un mouvement SAV autonome. L'entité enregistre l'équipement, l'agent terrain simple (**PHAOS**) à l'origine du constat, le motif technique d'irréparabilité, les preuves photographiques, et prépare la sortie définitive du stock avec blocage de sécurité.

# taches technique
- Créer l'entité TypeORM `Rebut` avec `id` (UUID), `produit_id` (UUID, ManyToOne vers Produit), `agent_id` (UUID, agent terrain simple **PHAOS**), `motif` (text), `latitude` (float), `longitude` (float), `date_rebut` (timestamptz), `entrepot_id` (UUID)
- Établir la liaison avec `PiecePreuve` pour conserver les photographies documentant le dommage irrémédiable
- Générer et exécuter la migration de base de données PostgreSQL créant la table `rebuts`
- Créer le DTO `CreateScrapDto` avec validation stricte du motif de déclassement et du produit concerné

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/sav/entities/rebut.entity.ts` — entité TypeORM `Rebut` et relations vers `Produit` et `PiecePreuve`.
  - `apps/api/src/modules/sav/dto/create-scrap.dto.ts` — DTO de validation (`produit_id` / `numero_serie`, `motif`, `entrepot_id`, `latitude`, `longitude`).
  - `apps/api/src/database/migrations/` — migration PostgreSQL créant la table `rebuts` avec clés étrangères et index.

# critère d'acceptation
- [ ] La table `rebuts` est créée avec ses index et clés étrangères appropriées
- [ ] Le motif de rebut est obligatoire
- [ ] La traçabilité vers l'Agent terrain simple (**PHAOS**) à l'origine du constat de mise au rebut est garantie
- [ ] L'entité est prête à être intégrée au workflow de blocage définitif

---

# Titre : Tâche 5.2 - Application Mobile : Canal Rebut SAV pour Agent terrain simple (PHAOS)

# description
Cette tâche développe le flux mobile du canal Rebut SAV. Ce canal est réservé exclusivement à l'**Agent terrain simple (PHAOS)**. L'agent identifie le produit défectueux, détaille la nature de l'avarie, capture les clichés de preuve de l'avarie et valide la mise au rebut avec géolocalisation automatique.

# taches technique
- Développer l'écran mobile `RebutProduitScreen.tsx` sur l'application React Native
- Restreindre l'accès au canal Rebut uniquement à l'**Agent terrain simple (PHAOS)**
- Intégrer l'identification rapide du produit par scan QR code ou numéro de série
- Formulaire dédié : champ textuel détaillé du motif de mise au rebut
- Capture photographique obligatoire montrant clairement la détérioration ou le défaut de fabrication
- Récupération automatique et inviolable des coordonnées GPS au moment de la validation

# fichiers concernés
- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/sav/RebutProduitScreen.tsx` — écran de déclaration de rebut avec scan QR/série, motif, photos et GPS automatique.
  - `apps/mobile/src/navigation/` — restriction de l'accès Rebut uniquement à l'Agent terrain simple (**PHAOS**).
  - `apps/mobile/src/services/sav.api.ts` — soumission multipart vers `POST /api/v1/sav/rebuts`.

# critère d'acceptation
- [ ] Seul l'Agent terrain simple (**PHAOS**) peut accéder au canal et déclarer une mise au rebut
- [ ] L'équipement doit être identifié avec certitude via son numéro de série ou son QR code
- [ ] Les photos de preuve du dommage sont obligatoires avant toute validation
- [ ] Les coordonnées GPS certifiées sont collectées sans saisie manuelle

---

# Titre : Tâche 5.3 - Moteur de mise au rebut SYSTEME PHAOS : Sortie de stock et blocage automatique

# description
Cette tâche développe le moteur transactionnel de sortie de stock et de blocage lors d'un rebut. Dès réception de la déclaration mobile soumise par l'Agent terrain simple (**PHAOS**), SYSTEME PHAOS capture le GPS et l'horodatage, historise l'événement dans la section Rebut, recalcule le stock avec diminution définitive du stock (-1), bascule le produit et le QR code au statut Rebuté et applique un blocage automatique et irréversible empêchant toute remise en circulation.

# taches technique
- Développer le contrôleur REST `POST /api/v1/sav/rebuts` protégé par les guards de rôle (`AGENT_TERRAIN` — **PHAOS** uniquement) avec prise en charge multipart des clichés
- Dans `RebutsService`, exécuter la transaction atomique TypeORM :
  - Consigner le dossier de rebut avec GPS et horodatage certifiés
  - Décrémenter définitivement le stock de l'entrepôt concerné (`stock_disponible -= 1`)
  - Basculer `statut_stock` du produit à `reforme` / `bloque` et ajouter le drapeau d'état Rebuté
  - Basculer immédiatement le statut du `CodeQR` à `bloque` avec motif automatique `"Matériel rebuté"`
  - Bloquer automatiquement le produit contre toute vente ou distribution ultérieure
- Historiser l'opération dans la section d'audit Rebut
- Émettre l'événement interne `sav.rebut.confirme` pour désactiver le produit sur l'ensemble des modules

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/sav/rebuts.controller.ts` — endpoint REST `POST /api/v1/sav/rebuts` avec gestion multipart et contrôle strict du rôle Agent terrain simple (**PHAOS**).
  - `apps/api/src/modules/sav/rebuts.service.ts` — transaction atomique de mise au rebut, décrémentation stock (-1), blocage produit/QR et émission d'événement.
  - `apps/api/src/modules/products/products.service.ts` — application du blocage irréversible sur le produit et le QR code.

# critère d'acceptation
- [ ] Le stock physique de l'entrepôt est immédiatement et automatiquement diminué de l'unité rebutée
- [ ] Le produit et son QR code passent au statut officiel Rebuté
- [ ] Le produit et son QR code sont automatiquement et définitivement bloqués contre toute utilisation future
- [ ] L'historique complet (motif, photos, GPS, date) est archivé dans la section Rebut du système

---

# Titre : Tâche 6.1 - Modélisation de l'entité Garantie (1 mois) et cycle de vie produit

# description
Cette tâche met en place le modèle de données assurant le suivi de la garantie légale d'un mois (30 jours) offerte sur les produits distribués ou vendus. Elle crée l'entité Garantie, gère le calcul du pourcentage de garantie restant en fonction de la date de prise en charge par le bénéficiaire, et assure la transition du statut produit vers Sous-garantie.

# taches technique
- Créer l'entité TypeORM `Garantie` avec colonnes `id` (UUID), `produit_id` (UUID, OneToOne vers Produit), `date_activation` (timestamptz), `date_expiration` (timestamptz), `statut` (enum: `'active'`, `'expiree'`), `pourcentage_restant` (float calculé)
- Relier l'entité `Garantie` à `Produit` et `Utilisateur` (ou bénéficiaire)
- Implémenter la méthode `calculerPourcentageGarantie(dateActivation: Date, dateExpiration: Date): number`
- Générer et exécuter la migration de base de données PostgreSQL correspondante
- Définir le statut de conformité / stock étendu `SOUS_GARANTIE = 'sous_garantie'`

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/garanties/entities/garantie.entity.ts` — entité TypeORM `Garantie` et relations vers `Produit` et bénéficiaire/utilisateur.
  - `apps/api/src/modules/products/entities/produit.entity.ts` — ajout du statut `SOUS_GARANTIE = 'sous_garantie'`.
  - `apps/api/src/database/migrations/` — migration PostgreSQL créant la table `garanties` et mettant à jour l'enum de statut produit.

# critère d'acceptation
- [ ] La table `garanties` est créée avec succès en base de données
- [ ] La durée de garantie est rigoureusement initialisée sur une période de 1 mois (30 jours) à compter de l'activation
- [ ] La méthode de calcul du pourcentage restant restitue une valeur décroissante exacte comprise entre 100% et 0%
- [ ] Le produit associé est qualifié sous le statut Sous-garantie tant que la date d'expiration n'est pas atteinte

---

# Titre : Tâche 6.2 - Déclenchement automatique de la garantie lors de la distribution ou de la vente

# description
Cette tâche développe le mécanisme événementiel qui déclenche automatiquement l'activation de la garantie de 1 mois dès que la remise du produit au bénéficiaire est constatée (soit lors de la validation d'une vente terrain, soit lors de l'enregistrement d'une distribution gratuite ou subventionnée).

# taches technique
- Créer le service `GarantiesService` gérant le cycle de vie des garanties
- Implémenter le listener d'événement `@OnEvent('vente.validee')` activant automatiquement la garantie pour le produit vendu
- Implémenter le listener d'événement `@OnEvent('distribution.enregistree')` activant automatiquement la garantie pour le produit distribué
- Dans la transaction, enregistrer `date_activation = date_mouvement`, `date_expiration = date_activation + 1 mois`, `statut = 'active'`
- Basculer le statut du produit à Sous-garantie et tracer l'activation dans l'historique du cycle de vie

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/garanties/garanties.service.ts` — calcul du pourcentage restant, activation automatique de la garantie (30 jours) et listeners `@OnEvent('vente.validee')` / `@OnEvent('distribution.enregistree')`.
  - `apps/api/src/modules/garanties/garanties.controller.ts` — exposition de l'endpoint `GET /api/v1/garanties`.
  - `apps/api/src/modules/garanties/garanties.module.ts` — enregistrement du module et des providers.

# critère d'acceptation
- [ ] Toute vente validée active instantanément une garantie d'un mois sur le produit concerné
- [ ] Toute distribution (gratuite ou subventionnée) active instantanément la garantie d'un mois
- [ ] La date d'activation correspond exactement à la date de remise constatée chez le bénéficiaire
- [ ] Le produit passe automatiquement au statut Sous-garantie sans intervention manuelle

---

# Titre : Tâche 6.3 - Interface Web Superadmin : Section GARANTIE avec affichage en mode liste

# description
Cette tâche conçoit l'écran Web de supervision des garanties au sein du tableau de bord Superadmin. La section GARANTIE affiche sous forme de liste exhaustive l'ensemble des équipements en circulation couverts par la garantie, le bénéficiaire rattaché, le statut produit Sous-garantie, ainsi qu'une barre de progression visuelle indiquant le pourcentage de garantie restant en temps réel.

# taches technique
- Créer la page Web `WarrantySupervisionPage.tsx` sous la route `/admin/garantie`
- Développer le service client API `warranty.service.ts` consommant l'endpoint `GET /api/v1/garanties`
- Concevoir le composant d'affichage en mode liste avec colonnes : Numéro de série, Modèle, Ménage/Bénéficiaire, Date de remise, Jauge du % restant, Statut
- Intégrer des alertes visuelles de proximité d'expiration (jaune à J-7, rouge à J-2 ou expiré)
- Intégrer un filtre dynamique par statut (`'active'`, `'expiree'`) et barre de recherche par numéro de série

# fichiers concernés
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/admin/WarrantySupervisionPage.tsx` — page de supervision en mode liste avec jauge de % restant, alertes d'expiration, filtres et recherche par numéro de série.
  - `apps/web/src/services/warranty.service.ts` — appel API vers `GET /api/v1/garanties`.
  - `apps/web/src/components/layout/Sidebar.tsx` & `apps/web/src/routes/` — ajout de la route `/admin/garantie` et de l'entrée de menu Superadmin.

# critère d'acceptation
- [ ] La section GARANTIE affiche en mode liste tous les produits sous garantie active ou expirée
- [ ] Le pourcentage restant de chaque produit est calculé et actualisé dynamiquement
- [ ] Le statut Sous-garantie est clairement mis en évidence par un badge vert
- [ ] Le Superadmin peut rechercher instantanément un produit par son numéro de série pour vérifier sa couverture

---

# Titre : Tâche 6.4 - Modélisation du Suivi d'usage SAV et structure des ménages bénéficiaires

# description
Cette tâche conçoit le modèle de données dédié au suivi d'usage après distribution ou vente. Elle modélise l'entité `SuiviUsageSAV` comprenant le ménage bénéficiaire (avec clé `id_menage - nom_menage` persistée automatiquement à chaque mouvement), l'indicateur booléen de sensibilisation réalisée, les critères conditionnels d'utilisation et d'incident, et la note de satisfaction de 1 à 5 étoiles.

# taches technique
- Créer l'entité TypeORM `SuiviUsageSAV` avec colonnes `id` (UUID), `produit_id` (UUID, ManyToOne vers Produit), `agent_id` (UUID, agent terrain simple **PHAOS**), `id_menage` (string), `nom_menage` (string), `sensibilisation_realisee` (boolean), `categorie_suivi` (enum: `'utilisation'`, `'incident'`), `detail_utilisation` (enum: `'mauvaises_pratiques'`, `'jamais_utilise'`, `'utilise_regulierement_partiellement'`, nullable), `detail_incident` (enum: `'casse'`, `'defaut_fabrication'`, `'inadaptation_marmites_locales'`, `'poignee_desserree'`, `'allumage_difficile'`, nullable), `satisfaction_etoiles` (int, min: 1, max: 5), coordonnées GPS et `date_suivi` (timestamptz)
- Assurer l'indexation de `id_menage` et `produit_id` pour faciliter la recherche croisée
- Créer et exécuter la migration PostgreSQL de création de la table `suivi_usage_sav`
- Écrire le DTO de validation `CreateUsageFollowupDto` avec validation conditionnelle stricte (champs utilisation vs incident mutuellement cohérents)

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/sav/entities/suivi-usage-sav.entity.ts` — entité TypeORM `SuiviUsageSAV`, enums utilisation/incident et relations.
  - `apps/api/src/modules/sav/dto/create-usage-followup.dto.ts` — DTO et validation conditionnelle (`categorie_suivi` vs `detail_utilisation` / `detail_incident`, `satisfaction_etoiles` 1..5).
  - `apps/api/src/database/migrations/` — migration PostgreSQL créant la table `suivi_usage_sav` avec index sur `id_menage` et `produit_id`.

# critère d'acceptation
- [ ] La table `suivi_usage_sav` est créée avec l'ensemble des contraintes d'intégrité requises
- [ ] La liste déroulante des ménages bénéficiaires est alimentée par les identifiants et noms enregistrés lors des mouvements antérieurs
- [ ] Le champ `satisfaction_etoiles` n'accepte que des entiers de 1 à 5
- [ ] Les options d'utilisation et d'incident respectent scrupuleusement les valeurs métier définies

---

# Titre : Tâche 6.5 - Application Mobile : Formulaire de Suivi d'usage SAV pour Agent terrain simple (PHAOS)

# description
Cette tâche développe le formulaire mobile dédié au Suivi d'usage SAV, exclusivement utilisable par l'**Agent terrain simple (PHAOS)**. Le formulaire intègre la sélection du ménage bénéficiaire (`id_ménage - nom_ménage`), le bouton cliquable Sensibilisation réalisée, le sélecteur conditionnel Utilisation / Incident, le composant d'évaluation par étoiles (1 à 5) et la capture GPS automatique.

# taches technique
- Créer l'écran mobile `SuiviUsageScreen.tsx` sur l'application React Native
- Restreindre l'accès au canal Suivi d'usage uniquement à l'**Agent terrain simple (PHAOS)**
- Intégrer la liste déroulante dynamique des ménages bénéficiaires filtrée selon les produits distribués ou vendus sur la zone
- Concevoir le bouton toggle interactif Sensibilisation réalisée (état actif / inactif)
- Développer la sélection conditionnelle exclusive entre :
  - `Utilisation` : dropdown avec options (*mauvaises pratiques d'usage*, *jamais utilisé*, *utilisé régulièrement/partiellement*)
  - `Incident` : dropdown avec options (*casse*, *défaut de fabrication*, *incidents d'inadaptation aux habitudes culinaires / incompatibilité avec les ustensiles : marmites locales*, *poignée desserrée*, *allumage difficile*)
- Intégrer le composant de notation client `Rating satisfaction client` de 1 à 5 étoiles
- Capturer automatiquement la position GPS de l'appareil et l'horodatage lors du clic sur Valider

# fichiers concernés
- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/sav/SuiviUsageScreen.tsx` — formulaire mobile de suivi d'usage (`id_menage - nom_menage`, toggle sensibilisation, sélecteurs conditionnels utilisation/incident, rating 1-5 étoiles, GPS).
  - `apps/mobile/src/navigation/` — restriction d'accès uniquement à l'Agent terrain simple (**PHAOS**).
  - `apps/mobile/src/services/sav.api.ts` — récupération des ménages bénéficiaires et soumission vers `POST /api/v1/sav/suivi-usage`.

# critère d'acceptation
- [ ] Seul l'Agent terrain simple (**PHAOS**) accède et soumet le formulaire de suivi d'usage
- [ ] L'Agent terrain sélectionne aisément le ménage bénéficiaire dans la liste déroulante formatée `id_menage - nom_menage`
- [ ] Le bouton Sensibilisation réalisée enregistre fidèlement l'action de sensibilisation
- [ ] La sélection conditionnelle affiche soit le menu des usages, soit le menu des incidents avec toutes les options prévues
- [ ] La note de satisfaction de 1 à 5 étoiles et les coordonnées GPS sont collectées et transmises lors de la validation

---

# Titre : Tâche 6.6 - Moteur de suivi d'usage SYSTEME PHAOS : Horodatage, GPS et historisation

# description
Cette tâche développe la logique backend de traitement et d'enregistrement du suivi d'usage dans SYSTEME PHAOS. Le service réceptionne la soumission mobile de l'Agent terrain simple (**PHAOS**), valide la conformité des données déclarées, certifie les coordonnées GPS et l'horodatage, enregistre l'évaluation dans la base de données et l'historise dans la section dédiée Suivi d'usage.

# taches technique
- Développer le contrôleur REST `POST /api/v1/sav/suivi-usage` protégé par les guards JWT et de rôle (`AGENT_TERRAIN` — **PHAOS** uniquement)
- Dans `SuiviUsageService`, enregistrer la transaction complète dans la table `suivi_usage_sav`
- Lier la fiche de suivi d'usage au produit, à la garantie en cours et au ménage bénéficiaire
- Historiser l'opération dans la section d'audit Suivi d'usage accessible depuis les portails de supervision
- Émettre l'événement interne `sav.suivi_usage.enregistre` pour notifier le Superadmin de l'apparition éventuelle d'un incident

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/sav/suivi-usage.controller.ts` — endpoint REST `POST /api/v1/sav/suivi-usage` et endpoints de consultation/historique.
  - `apps/api/src/modules/sav/suivi-usage.service.ts` — persistance, liaison produit/garantie/ménage, historisation d'audit et émission de `sav.suivi_usage.enregistre`.

# critère d'acceptation
- [ ] Le dossier de suivi d'usage est persisté avec succès avec son horodatage et sa localisation GPS certifiée
- [ ] L'historique complet est consultable dans la section Suivi d'usage de SYSTEME PHAOS
- [ ] Si un incident est déclaré, une alerte d'attention est générée pour faciliter l'arbitrage ultérieur du Superadmin
- [ ] Les données de satisfaction et de sensibilisation sont immédiatement consolidées pour les rapports statistiques

---

# Titre : Tâche 6.7 - Interface Web Superadmin : Revue de suivi d'usage et arbitrage SAV (Retour vs Rebut)

# description
Cette tâche conçoit l'interface d'arbitrage Superadmin pour le traitement des fiches de suivi d'usage, particulièrement lorsqu'un incident est rapporté. Le Superadmin contrôle la validité de la garantie (1 mois) du produit concerné, instruit le dossier de suivi d'usage puis oriente le matériel vers l'un des deux flux opérationnels d'arbitrage : réintégration via le flux Retour (`*Retour`) ou déclassement définitif via le flux Rebut (`*Rebut`).

# taches technique
- Créer la page Web d'arbitrage SAV `SavArbitrationPage.tsx` sous la route `/admin/sav/arbitrage`
- Développer la vue d'instruction affichant : Produit, Ménage, État de la garantie (% restant et statut), Synthèse de l'incident ou de l'usage, Position GPS
- Intégrer les deux boutons d'action décisionnels :
  - Bouton `*Retour` : bascule le dossier vers la procédure de Retour produit (Tâche 4.3), planifiant la remise en stock après contrôle
  - Bouton `*Rebut` : bascule le dossier vers la procédure de Rebut (Tâche 5.3), actant la sortie de stock et le blocage irréversible du produit/QR
- Tracer la décision d'arbitrage dans le dossier SAV avec mention de l'administrateur, date et motif décisionnel

# fichiers concernés
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/admin/SavArbitrationPage.tsx` — interface d'instruction et d'arbitrage SAV avec contrôle de garantie et boutons `*Retour` / `*Rebut`.
  - `apps/web/src/services/sav.service.ts` — appels API de consultation des suivis d'usage et déclenchement de l'arbitrage Retour / Rebut.
  - `apps/web/src/components/layout/Sidebar.tsx` & `apps/web/src/routes/` — ajout de la route `/admin/sav/arbitrage` et de l'entrée de menu Superadmin.

# critère d'acceptation
- [ ] Le Superadmin visualise en un coup d'œil l'éligibilité de la garantie du produit et la nature de l'incident remonté par l'Agent terrain simple (**PHAOS**)
- [ ] Le clic sur `*Retour` redirige le flux vers l'entrée en stock et l'actualisation du statut en En stock
- [ ] Le clic sur `*Rebut` déclenche la diminution définitive du stock et le blocage automatique du produit et du QR code
- [ ] Chaque arbitrage est consigné de façon inaltérable dans le registre d'audit SAV de SYSTEME PHAOS