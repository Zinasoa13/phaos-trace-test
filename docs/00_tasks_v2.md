# Titre : Tâche 1.1 - Suppression des modules Transfert et Inventaire, et simplification du rôle des Entrepôts

# description

Cette tâche nettoie l'architecture applicative (Backend API, Frontend Web et Mobile) en supprimant définitivement les fonctionnalités d'inventaire initial/contrôle et de transfert inter-entrepôts, les produits étant désormais directement chargés via l'importation de données. Elle redéfinit également l'usage des entrepôts qui servent uniquement de cloisonnement de visibilité afin que chaque responsable d'entreprise ne consulte que les produits et mouvements appartenant à son organisation.

# taches technique

- **Suppression côté Backend (NestJS)** :
  - Supprimer ou désactiver les contrôleurs, services, DTOs et routes liés aux modules `inventaire` (initial, contrôle de réception, anomalies d'inventaire) et `transfert` (départ, transit, réception, arbitrage).
  - Conserver les tables d'historique existantes en base si nécessaire pour la rétrocompatibilité, mais retirer toute logique d'incrémentation/décrémentation liée aux inventaires et transferts.
  - Mettre à jour les Guards et Services du module `warehouses` (Entrepôts) pour filtrer strictement les requêtes de consultation des produits et mouvements selon l'entreprise/organisation rattachée à l'entrepôt de l'utilisateur connecté.

- **Suppression côté Frontend Web & Mobile** :
  - Retirer les entrées de menu, routes, pages et composants UI correspondant aux sections **Inventaire**, **Contrôle d'inventaire** et **Transfert entre entrepôts**.
  - Adapter la vue **Entrepôts** pour la restreindre au paramétrage des liaisons entrepôt ↔ entreprise et à la consultation cloisonnée des mouvements.

# fichiers concernés

- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/inventaire/` (ou `inventory/`) — contrôleurs, services, DTOs et tests unitaires à supprimer/désactiver.
  - `apps/api/src/modules/transferts/` (ou `transfers/`) — contrôleurs, services, DTOs et tests unitaires à supprimer/désactiver.
  - `apps/api/src/app.module.ts` — retrait des imports de modules Inventaire et Transfert.
  - `apps/api/src/modules/warehouses/` (contrôleur et service) — filtrage des produits et mouvements par entreprise rattachée à l'entrepôt.
  - `apps/api/src/modules/imports/` — suppression de l'étape bloquante d'inventaire initial post-import.

- **Frontend Web (`apps/web`)** :
  - `apps/web/src/routes/` (ou `App.tsx`) — suppression des routes d'inventaire et de transfert.
  - `apps/web/src/components/layout/Sidebar.tsx` (ou menu de navigation) — retrait des entrées de menu Inventaire et Transferts.
  - `apps/web/src/pages/inventaire/` & `apps/web/src/pages/transferts/` — suppression des pages et composants associés.
  - `apps/web/src/pages/entrepots/` — adaptation pour le cloisonnement par entreprise.

- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/navigation/` & `apps/mobile/src/screens/` — suppression des écrans et services liés aux transferts et contrôles d'inventaire.

# critère d'acceptation

- [ ] Les routes API et écrans Web/Mobile de transfert et d'inventaire ne sont plus accessibles ni visibles dans la navigation.
- [ ] L'importation de données charge directement les produits sans exiger d'étape préalable de validation d'inventaire initial.
- [ ] Un responsable d'entreprise connecté ne visualise que les produits et mouvements rattachés aux entrepôts de sa propre entreprise.
- [ ] Les builds Backend (`api`), Frontend (`web`) et Mobile (`mobile`) passent sans erreur de référence orpheline.

---

# Titre : Tâche 1.2 - Synchronisation des Tiers / Clients avec l'API Dolibarr
# description
Cette tâche met en place le connecteur d'intégration entre le système PHAOS TRACE et l'API REST de Dolibarr pour la création et la synchronisation des tiers (entreprises partenaires, distributeurs ou bailleurs de fonds). Lors de la création d'une structure dans PHAOS, le connecteur crée ou associe le tiers correspondant dans Dolibarr et stocke son identifiant unique.
# taches technique
- Développer le service HTTP `DolibarrApiClient` avec configuration centralisée (URL de base, clé d'API DOLAPIKEY, timeout, retry policy)
- Implémenter le service `TiersDolibarrService` exposant la méthode `synchroniserTiers(nom, type_client, details)`
- Développer la gestion des erreurs d'appel réseau et la journalisation des échanges avec Dolibarr
- Implémenter un mécanisme de résilience en cas d'indisponibilité momentanée du serveur Dolibarr
- Créer des tests unitaires et mocks simulant l'API Dolibarr
# critère d'acceptation
- [ ] Le connecteur s'authentifie avec succès auprès de l'API Dolibarr via les en-têtes configurés
- [ ] L'appel à `synchroniserTiers` crée un nouveau Tiers/Client dans Dolibarr et retourne son `id_tiers`
- [ ] En cas d'erreur de communication avec Dolibarr, l'exception est interceptée, tracée dans les logs et n'entraîne pas de crash non géré
- [ ] Les données transmises (raison sociale, type tiers, coordonnées) respectent scrupuleusement le schéma Dolibarr

---

# Titre : Tâche 1.3 - Générateur de mots de passe sécurisés et hachage bcrypt
# description
Cette tâche implémente le module cryptographique chargé de produire des mots de passe aléatoires à haute entropie lors de la création d'un compte utilisateur, ainsi que le hachage sécurisé à sens unique via l'algorithme bcrypt avant stockage en base de données.
# taches technique
- Créer un utilitaire `PasswordGeneratorService` produisant des mots de passe temporaires aléatoires (longueur >= 12, majuscules, minuscules, chiffres, caractères spéciaux)
- Implémenter le service de hachage `PasswordHashService` utilisant `bcrypt` avec un coût de salage (salt rounds) configuré à 10 ou 12
- Développer la méthode de comparaison sécurisée `verifierMotDePasse(clair, hash)` résistante aux attaques par analyse temporelle
- Écrire des tests unitaires validant l'entropie du générateur et l'impossibilité de retrouver le mot de passe en clair à partir du hash
# critère d'acceptation
- [ ] Le mot de passe généré contient au moins 12 caractères combinant 4 classes de caractères différentes
- [ ] Le hash généré respecte le format standard bcrypt ($2b$...)
- [ ] La fonction de vérification valide correctement le bon mot de passe et rejette tout mot de passe erroné
- [ ] Le mot de passe en clair n'est jamais écrit dans les logs ni persisté dans la base de données

---

# Titre : Tâche 1.4 - Endpoint d'inscription et interface Superadmin avec copie de mot de passe
# description
Cette tâche développe le flux complet de création de compte par le Superadmin : l'endpoint API dédié validant les données d'entrée, l'appel aux services de génération de mot de passe et de synchronisation Dolibarr, ainsi que le formulaire Web dédié incluant un composant pour copier immédiatement le mot de passe temporaire dans le presse-papier.
# taches technique
- Définir le DTO d'entrée `CreateUserDto` avec validation stricte (`nom_utilisateur`, `email`, `role`, `sous_role`, `id_tiers`)
- Créer le contrôleur REST `POST /api/v1/auth/users` protégé par le rôle Superadmin
- Orchestrer dans `UsersService` : vérification des doublons, synchronisation Dolibarr, génération de mot de passe, hachage et persistance
- Développer l'écran Web React de création de compte utilisateur avec formulaire interactif
- Intégrer une boîte de dialogue modale affichant le mot de passe généré en clair avec un bouton "Copier dans le presse-papier" et un indicateur visuel de succès
# critère d'acceptation
- [ ] Seul un utilisateur authentifié avec le rôle Superadmin peut accéder à l'endpoint de création de compte
- [ ] Si un champ obligatoire est manquant ou que le format d'email est invalide, l'API renvoie un code 400 détaillé
- [ ] Le compte utilisateur est créé en base et lié à son `dolibarr_tiers_id`
- [ ] Le mot de passe temporaire en clair est retourné une seule et unique fois dans la réponse de création au Superadmin
- [ ] L'interface Web affiche une modale claire permettant de copier le mot de passe généré en un clic

---

# Titre : Tâche 1.5 - Service d'authentification JWT et Guards de contrôle d'accès (RBAC)
# description
Cette tâche implémente la mécanique d'authentification par jeton JWT (JSON Web Token) et le contrôle d'accès basé sur les rôles (RBAC) au niveau de l'API. Elle sécurise l'ensemble des routes en validant la signature du jeton et les autorisations associées aux rôles et sous-rôles.
# taches technique
- Configurer le module `@nestjs/jwt` avec clé secrète, algorithme de signature (HS256 ou RS256) et durée de validité du token
- Développer la méthode `connexion(email, mot_de_passe)` validant les identifiants et générant le payload JWT (id, email, role, sous_role, dolibarr_tiers_id)
- Créer le guard `JwtAuthGuard` extrayant et validant le token Bearer dans les en-têtes HTTP `Authorization`
- Créer le guard `RolesGuard` et le décorateur `@Roles(...)` pour restreindre l'accès aux endpoints selon les rôles exigés
- Mettre en place le filtre de gestion des erreurs d'authentification retournant des codes HTTP 401 (Non authentifié) ou 403 (Non autorisé)
# critère d'acceptation
- [ ] Une tentative de connexion avec des identifiants valides renvoie un token JWT et les informations de profil
- [ ] Une tentative de connexion avec un mot de passe erroné ou un compte inactif renvoie un code 401
- [ ] Les routes annotées avec `@UseGuards(JwtAuthGuard)` refusent tout appel sans token valide
- [ ] Les routes réservées au Superadmin refusent l'accès aux autres rôles avec une erreur 403 Forbidden
- [ ] Le payload du token permet d'extraire de manière fiable le rôle et l'organisation de l'utilisateur appelant

---

# Titre : Tâche 1.6 - Interface de connexion et redirection dynamique selon le rôle (Web & Mobile)
# description
Cette tâche réalise les formulaires de connexion sur les applications Web et Mobile, la gestion de l'état d'authentification (stockage sécurisé du token) et le routage conditionnel post-connexion orientant l'utilisateur directement vers son écran d'accueil métier selon son profil.
# taches technique
- Développer l'écran de login sur l'application Web (React / Tailwind) avec champs identifiant, mot de passe et gestion des messages d'erreur
- Développer l'écran de login sur l'application Mobile (React Native / Expo) avec gestion du clavier virtuel et stockage sécurisé via `Expo SecureStore`
- Mettre en place le store global d'authentification (Zustand ou Redux) gérant la session, le token et le profil utilisateur
- Implémenter le moteur de routage conditionnel : redirection Superadmin vers le tableau de bord d'administration, Responsable entreprise vers l'espace entreprise, Responsable stock vers la gestion stock, et Agent terrain vers le menu des actions terrain
- Gérer la déconnexion avec purge des tokens en mémoire et dans le stockage local
# critère d'acceptation
- [ ] L'utilisateur peut saisir ses identifiants et soumettre le formulaire sur le Web ou sur son smartphone
- [ ] En cas d'erreur de saisie, un message d'alerte explicite s'affiche sans bloquer l'interface
- [ ] Dès connexion réussie, le Superadmin est automatiquement dirigé vers le dashboard Superadmin
- [ ] Dès connexion réussie, l'Agent terrain est automatiquement dirigé vers l'accueil des opérations mobiles
- [ ] La déconnexion supprime immédiatement les tokens de session et renvoie vers l'écran de login

---

# Titre : Tâche 2.1 - Modélisation des entités d'importation, lots et produits
# description
Cette tâche modélise la persistance des données relatives aux campagnes d'importation, aux regroupements de lots techniques et aux caractéristiques physiques des foyers améliorés. Elle met en place les tables `LotImport`, `LotProduit` et `Produit` avec l'ensemble des contraintes relationnelles.
# taches technique
- Créer la table `LotImport` : `id` (UUID), `nom_fichier`, `empreinte_fichier` (hash SHA-256), `nombre_lignes`, `statut` ('en_cours', 'valide', 'rejete'), `date_creation`
- Créer la table `LotProduit` : `id` (UUID), `code_lot`, `id_entreprise_ref`, `signature_caracteristiques`, `date_creation`
- Créer la table `Produit` avec tous les attributs spécifiés : `id`, `numero_serie` (unique), `reference_lot`, `categorie`, `modele`, `combustible`, `materiau`, `prix_indicatif`, `masse`, `rendement`, `economie_combustible`, `dimensions`, `statut_conformite`, `statut_stock`, `unites_en_transit`
- Établir les relations de clés étrangères : `LotImport` 1->* `Produit`, `LotProduit` 1->* `Produit`
- Appliquer les migrations de base de données correspondantes
# critère d'acceptation
- [ ] Les tables `lots_import`, `lots_produit` et `produits` sont créées avec tous les types de données appropriés (FLOAT pour les rendements/masses, VARCHAR pour les codes)
- [ ] L'intégrité référentielle entre les produits et leurs lots d'importation est garantie
- [ ] Un index unique est positionné sur `numero_serie` de la table `produits`
- [ ] Les valeurs par défaut (`statut_stock = 'en_attente'`, `unites_en_transit = 0`) sont correctement configurées

---

# Titre : Tâche 2.2 - Upload de fichier Excel, calcul d'empreinte SHA-256 et historisation
# description
Cette tâche met en place la réception sécurisée des fichiers de données Excel (.xlsx/.csv) téléversés par le Superadmin. Elle intègre le calcul systématique d'une empreinte cryptographique SHA-256 du fichier pour garantir son intégrité, détecter d'éventuels imports redondants et archiver l'historique de l'opération.
# taches technique
- Configurer l'intercepteur de téléversement multipart (`FileInterceptor` avec Multer) avec validation des types MIME (.xlsx, .xls, .csv) et limitation de taille
- Développer le service de calcul d'empreinte SHA-256 à partir du buffer du fichier entrant
- Vérifier si une empreinte identique existe déjà en base pour alerter d'un risque de double import
- Créer l'enregistrement d'historique dans `LotImport` avec le nom de fichier d'origine, le hash et l'horodatage
- Développer l'endpoint REST `POST /api/v1/imports/excel`
# critère d'acceptation
- [ ] L'API accepte les fichiers Excel valides et rejette tout format non autorisé avec un code 415 (Unsupported Media Type)
- [ ] Le hash SHA-256 du fichier téléversé est calculé et stocké de manière exacte
- [ ] Une tentative de téléverser un fichier dont l'empreinte existe déjà signale un avertissement de doublon d'import
- [ ] Une ligne d'historique est immédiatement insérée dans `LotImport` avec le statut `en_cours`

---

# Titre : Tâche 2.3 - Extraction, mapping des colonnes et normalisation des données techniques
# description
Cette tâche analyse le contenu tabulaire du fichier Excel importé, extrait chaque ligne de produit, identifie dynamiquement les colonnes attendues (modèle, combustible, rendement, dimensions, etc.) et convertit les données brutes en objets métiers normalisés et typés.
# taches technique
- Développer le processeur de lecture de feuilles de calcul avec `exceljs`
- Implémenter l'algorithme de mapping tolérant aux variations d'intitulés d'en-tête de colonnes (insensible à la casse, suppression des accents et espaces superflus)
- Parser et convertir les types de données : conversion des chaînes en nombres à virgule flottante pour le rendement, la masse et les cotes
- Détecter et isoler les lignes présentant des valeurs nulles ou mal formatées pour traitement d'erreur
- Développer la méthode `mapperColonnes(buffer)` renvoyant la collection structurée des produits pré-enregistrés
# critère d'acceptation
- [ ] Le service extrait l'intégralité des lignes de données présentes dans le classeur Excel
- [ ] Les colonnes obligatoires (modèle, combustible, catégorie) sont correctement mappées vers les champs du modèle
- [ ] Les valeurs numériques sont converties sans perte de précision et les séparateurs décimaux (virgule ou point) sont gérés
- [ ] Le nombre de lignes extraites est mis à jour dans l'enregistrement de `LotImport`

---

# Titre : Tâche 2.4 - Génération des numéros de série séquentiels et des codes de lot
# description
Cette tâche implémente l'algorithme d'attribution systématique d'un numéro de série unique pour chaque foyer amélioré importé, ainsi que la génération d'un code de lot standardisé regroupant les équipements partageant la même signature de caractéristiques techniques.
# taches technique
- Développer le générateur de numéros de série respectant le format institutionnel PHAOS (ex: `PHS-{ANNEE}-{CODE_ENTREPRISE}-{SEQ_NUM}`)
- Implémenter l'algorithme de calcul de signature technique combinant catégorie, modèle, combustible et dimensions
- Développer la méthode `genererCodeLot()` créant ou réutilisant un code de lot pour les produits ayant la même signature au sein de l'import
- Associer à chaque produit en mémoire son numéro de série unique et sa référence de lot
- Garantir l'absence de collision de numéros de série avec la base existante via réservation de séquences
# critère d'acceptation
- [ ] Chaque équipement extrait de l'Excel reçoit un numéro de série unique et non prédictible par des tiers
- [ ] Deux équipements ayant des caractéristiques techniques identiques au sein du même import sont rattachés au même code de lot
- [ ] Le code de lot généré est lisible et traçable (ex: `LOT-2026-FBA-001`)
- [ ] Le système garantit qu'aucun numéro de série généré n'entre en collision avec un équipement déjà existant en base

---

# Titre : Tâche 2.5 - Moteur de contrôle automatique de conformité et calcul du score de risque
# description
Cette tâche développe le moteur de règles métier qui inspecte chaque ligne de produit importée. Il vérifie le respect des seuils de conformité thermique et dimensionnelle (rendement minimum, économie de combustible, épaisseur de coque) et calcule un score de risque qualifiant l'équipement.
# taches technique
- Définir la table des règles de validation technique des foyers améliorés (ex: rendement > 25%, économie > 30%, épaisseurs conformes aux normes)
- Implémenter le service `ControleConformiteService` exécutant la validation ligne à ligne
- Calculer le statut de conformité pour chaque produit : `CONFORME`, `NON_CONFORME_MINEUR`, ou `NON_CONFORME_MAJEUR`
- Renseigner les champs `statut_conformite` et générer les motifs de non-conformité détaillés
- Renvoyer un rapport de contrôle synthétique résumant les taux de conformité du lot
# critère d'acceptation
- [ ] Toutes les lignes de produits importées sont automatiquement soumises au moteur de contrôle
- [ ] Les produits respectant l'ensemble des seuils normatifs reçoivent le statut `CONFORME`
- [ ] Tout écart mineur ou valeur limite est qualifié en anomalie mineure
- [ ] Tout équipement présentant une dérive majeure (ex: rendement aberrant ou donnée critique manquante) est marqué en anomalie majeure avec le détail de l'erreur

---

# Titre : Tâche 2.6 - Interface Web d'aperçu tabulaire, d'édition en ligne et de sauvegarde locale
# description
Cette tâche crée l'interface utilisateur sur l'application Web permettant au Superadmin d'examiner le tableau des produits importés, de visualiser immédiatement les alertes de conformité, de modifier directement les cellules erronées, et d'enregistrer localement le tableau corrigé avant validation définitive.
# taches technique
- Développer le composant de tableau interactif (DataGrid) sous React avec pagination, filtres et tri par statut de conformité
- Intégrer des indicateurs visuels de conformité (badges vert, orange, rouge) au niveau de chaque ligne
- Implémenter l'édition directe en ligne (inline cell editing) permettant de rectifier une valeur erronée (prix, cote, matériau)
- Créer l'endpoint REST `PATCH /api/v1/imports/:id/rows/:rowId` pour persister les modifications unilatérales d'une ligne
- Développer la fonction de sauvegarde locale de l'état du tableau permettant de reprendre la relecture plus tard
# critère d'acceptation
- [ ] Le Superadmin visualise l'intégralité du tableau de données avec surlignage clair des lignes en anomalie
- [ ] Le Superadmin peut cliquer sur une cellule pour modifier une valeur et valider la modification
- [ ] La modification recalcule en temps réel le statut de conformité de la ligne éditée
- [ ] Le bouton "Sauvegarder" enregistre l'état corrigé sans altérer les numéros de série attribués
- [ ] Le Superadmin peut quitter l'écran et retrouver son tableau dans l'état sauvegardé

---

# Titre : Tâche 3.1 - Service de génération cryptographique et matricielle des codes QR
# description
Cette tâche met en place le service de génération des QR codes unitaires. Pour chaque numéro de série de produit, le service génère un identifiant cryptographique infalsifiable, encode la charge utile normalisée PHAOS et synthétise l'image matricielle du QR code (formats PNG et SVG).
# taches technique
- Développer le service `QrCodeGeneratorService` utilisant la bibliothèque `qrcode`
- Définir le format de la charge utile encodée dans le QR code (URL sécurisée ou URI normalisée intégrant l'identifiant et une signature de contrôle)
- Configurer les paramètres de rendu : niveau de correction d'erreur élevé (Level H), marges et dimensions optimisées pour scan caméra
- Générer pour chaque équipement le flux binaire de l'image (PNG haute définition pour impression)
- Créer des tests unitaires validant la conformité du décodage du QR code généré
# critère d'acceptation
- [ ] Pour chaque numéro de série fourni, le service génère un code textuel unique et l'image QR correspondante
- [ ] L'image générée est d'une résolution suffisante et lisible par un capteur caméra standard en condition de faible éclairage
- [ ] Le niveau de correction d'erreur permet de décoder le QR code même avec une obstruction ou dégradation partielle de 25%
- [ ] La charge utile décodée contient l'identifiant univoque du produit permettant son interrogation immédiate

---

# Titre : Tâche 3.2 - Enregistrement et persistance des QR codes avec statut initial non-attribué
# description
Cette tâche assure le stockage des images QR générées et l'enregistrement de leurs métadonnées en base de données. Chaque QR code créé est rattaché à son équipement dans la table `CodeQR` et reçoit impérativement le statut initial « non-attribué » dans l'attente de son activation opérationnelle.
# taches technique
- Créer la table `CodeQR` : `id` (UUID), `code` (string unique), `url_image`, `statut` ('non-attribue', 'active', 'bloque', 'distribue'), `date_generation`, `date_activation`
- Lier la table `CodeQR` en relation 1-à-1 avec la table `Produit`
- Implémenter le service de stockage de fichiers (disque local sécurisé ou stockage objet S3) et génération de l'`url_image`
- Développer la méthode d'insertion par lot pour persister des milliers de QR codes de manière optimisée
- Créer l'endpoint REST batch `POST /api/v1/qrcodes/generate-batch`
# critère d'acceptation
- [ ] Chaque enregistrement de QR code est créé avec le statut obligatoire `non-attribue`
- [ ] L'URL de l'image pointe vers un fichier valide et accessible pour l'affichage et l'impression
- [ ] La liaison stricte un-pour-un entre le produit et son CodeQR est respectée en base de données
- [ ] L'insertion par lot s'exécute sous transaction pour éviter toute génération partielle en cas d'interruption

---

# Titre : Tâche 3.3 - Synchronisation des fiches descriptives produits sans QR code vers Dolibarr
# description
Cette tâche connecte le catalogue PHAOS à l'ERP Dolibarr pour enregistrer les nouveaux produits créés. Conformément aux exigences d'architecture et de sécurité, seules les caractéristiques descriptives, de prix et de référence sont transmises à Dolibarr ; le QR code demeure strictement confidentiel et administré au sein de PHAOS.
# taches technique
- Modéliser la classe de transfert `FicheProduitDolibarr` (`id_produit_dolibarr`, `ref`, `libelle`, `prix`)
- Implémenter la méthode `envoyerFicheProduit(produit)` au sein du service d'intégration Dolibarr
- Construire le payload REST destiné à l'endpoint `/products` de Dolibarr avec les champs techniques en attributs supplémentaires
- Exclure formellement l'URL de l'image QR code, la clé de signature et le hash du QR code du payload transmis
- Enregistrer dans l'entité `Produit` de PHAOS la référence Dolibarr (`id_produit_source` / `id_produit_dolibarr`) retournée par l'ERP
# critère d'acceptation
- [ ] Chaque produit validé dans PHAOS génère une fiche produit correspondante dans le catalogue Dolibarr
- [ ] La référence et le libellé du produit sont parfaitement synchronisés entre les deux systèmes
- [ ] Aucune donnée relative au QR code (code brut, lien image ou clé secrète) n'est envoyée à l'API Dolibarr
- [ ] L'identifiant Dolibarr retourné est consigné dans la fiche du produit PHAOS pour assurer la traçabilité croisée

---

# Titre : Tâche 3.4 - Moteur de mise en page et export de planches d'étiquettes PDF pour impression
# description
Cette tâche développe le générateur de planches d'étiquettes PDF prêtes pour l'impression industrielle. Elle assemble les images des QR codes générés, les numéros de série lisibles en clair et les références de lots dans une grille au format standard (A4) avec repères de découpe pour l'atelier.
# taches technique
- Implémenter le service de génération de document PDF utilisant `pdfkit`
- Configurer le gabarit de mise en page pour étiquettes autocollantes standard A4 (ex: grille 3x8 ou 4x10 avec marges paramétrables)
- Intégrer sur chaque vignette : l'image du QR code en haute définition, le numéro de série sous forme textuelle, le nom du modèle et le logo du programme
- Ajouter les repères de massicotage / découpe entre les étiquettes
- Développer l'endpoint REST de téléchargement en flux binaire `GET /api/v1/qrcodes/export-pdf?lotId=...`
- Intégrer le bouton de téléchargement avec prévisualisation sur l'application Web Superadmin
# critère d'acceptation
- [ ] Le document PDF généré est immédiatement téléchargeable au format A4
- [ ] La disposition des étiquettes respecte une grille géométrique exacte compatible avec le papier étiquette standard
- [ ] Chaque étiquette comporte le QR code scannable et son numéro de série lisible à l'œil nu
- [ ] Les QR codes imprimés sur la planche sont testés et décodables à 100 % par un lecteur optique

---

# Titre : Tâche 4.1 - Moteur de détection de doublons et contrôle d'intégrité avant activation
# description
Cette tâche met en place le vérificateur d'unicité et d'intégrité exécuté préalablement à l'activation en masse des QR codes. Elle inspecte l'ensemble des codes à activer, compare leurs identifiants avec la base existante et détecte toute tentative de double attribution ou de collision.
# taches technique
- Développer la méthode `verifierDoublon(listeCodeQrIds)` dans `CodeQRService`
- Écrire les requêtes de vérification d'unicité croisant les tables `CodeQR` et `Produit`
- Vérifier que chaque QR code cible est bien au statut préalable `non-attribue`
- Détecter les éventuels doublons intra-lot (codes dupliqués dans le même lot) et inter-lots (collision avec un code déjà existant)
- Isoler la liste des identifiants sains et la liste des identifiants en anomalie de doublon
# critère d'acceptation
- [ ] Le vérificateur identifie immédiatement tout code déjà attribué ou activé par le passé
- [ ] Le vérificateur détecte tout doublon au sein de la sélection transmise
- [ ] L'analyse retourne une distinction claire entre les éléments conformes et les éléments suspects
- [ ] Aucun traitement d'activation n'est appliqué tant que le contrôle de détection n'est pas terminé

---

# Titre : Tâche 4.2 - Procédure de blocage automatique des QR codes doublons et génération d'alerte rouge
# description
Cette tâche implémente la réaction sécurisée du système lorsqu'un doublon de QR code est détecté lors du processus d'activation. Le QR code conflictuel est immédiatement basculé à l'état « bloqué » et une alerte de gravité maximale (rouge) est inscrite dans le registre des anomalies.
# taches technique
- Développer la méthode `bloquer(qrId, motif)` passant le statut du `CodeQR` à `bloque`
- Créer la table `AlerteAnomalie` : `id` (UUID), `type_anomalie`, `gravite` ('faible', 'moyenne', 'grave'), `couleur` ('vert', 'orange', 'rouge'), `statut` ('ouverte', 'en_cours', 'resolue'), `description`, `date_detection`, `date_resolution`
- Implémenter le service de création d'anomalie `declencherAlerte()` typé `DOUBLON_QR` avec gravité `grave` et couleur `rouge`
- Émettre un événement d'alerte critique temps réel à destination de l'interface Superadmin (WebSocket ou SSE)
- Journaliser l'incident de sécurité dans les logs d'audit avec les métadonnées du produit
# critère d'acceptation
- [ ] Tout QR code identifié comme doublon passe immédiatement au statut `bloque`
- [ ] Une alerte anomalie rouge avec la qualification « grave » est automatiquement insérée en base de données
- [ ] L'alerte contient la description de l'incident, le numéro de série concerné et l'horodatage exact
- [ ] Le produit rattaché au QR code bloqué est rendu inaccessible pour toute opération de distribution ou transfert

---

# Titre : Tâche 4.3 - Mécanisme de régénération unitaire de QR code pour produit ciblé
# description
Cette tâche permet au Superadmin, suite à la détection et au blocage d'un QR code conflictuel, de cibler le produit concerné pour générer un nouveau QR code unitaire entièrement sain, permettant ainsi de résoudre l'anomalie sans rejeter tout le lot.
# taches technique
- Développer la méthode `regenerer(produitId)` dans `CodeQRService`
- Révoquer définitivement l'ancien code QR lié et créer un nouveau `CodeQR` avec un code cryptographique neuf et une nouvelle image
- Mettre à jour la liaison du `Produit` vers le nouvel enregistrement `CodeQR` avec le statut `non-attribue`
- Créer l'endpoint REST `POST /api/v1/qrcodes/:id/regenerate` accessible au Superadmin
- Mettre à jour l'anomalie associée pour indiquer la régénération en cours
# critère d'acceptation
- [ ] Le Superadmin peut déclencher la régénération d'un QR code depuis la fiche d'anomalie ou la liste des produits bloqués
- [ ] L'ancien QR code reste conservé en historique avec le statut `bloque` ou `revoque`
- [ ] Le nouveau QR code généré est unique, valide, et assigné au produit avec le statut initial `non-attribue`
- [ ] Le nouveau QR code peut être intégré dans un nouveau cycle d'activation en masse

---

# Titre : Tâche 4.4 - Traitement transactionnel de l'activation en masse et passage en stock disponible
# description
Cette tâche exécute l'activation opérationnelle en masse des QR codes certifiés sans anomalie. Sous transaction ACID, le statut des QR codes bascule à « active » et les produits correspondants entrent officiellement dans le stock disponible de l'entreprise.
# taches technique
- Développer la méthode transactionnelle `activerEnMasse(listeIds)` sous transaction de base de données
- Mettre à jour les enregistrements `CodeQR` cibles : `statut = 'active'`, `date_activation = NOW()`
- Mettre à jour les enregistrements `Produit` correspondants : `statut_stock = 'en_stock'`, `statut_conformite = 'valide'`
- Créer l'endpoint REST `POST /api/v1/qrcodes/activate-batch`
- Émettre un événement d'audit récapitulant le nombre de produits activés avec succès
# critère d'acceptation
- [ ] L'ensemble des QR codes sélectionnés et validés basculent de manière atomique au statut `active`
- [ ] Les produits associés passent simultanément au statut `en_stock`
- [ ] Si une seule erreur critique survient pendant la transaction, l'ensemble de l'opération est annulé (rollback)
- [ ] Les produits activés deviennent éligibles aux mouvements de stock (inventaire, expédition, transfert)

---

# Titre : Tâche 4.5 - Interface Web d'activation par lot, visualisation des alertes et actions correctives
# description
Cette tâche conçoit l'écran d'activation sur le portail Web Superadmin. Elle propose une vue d'ensemble des lots prêts à l'activation, affiche les alertes rouges en cas de doublons détectés, et fournit les boutons d'action d'activation en masse et de régénération unitaire.
# taches technique
- Développer l'interface de sélection des lots et des codes QR en attente d'activation
- Intégrer la modale d'alerte visuelle rouge en cas de blocage d'un ou plusieurs QR codes avec la liste des références incriminées
- Intégrer le bouton d'action "Régénérer le QR code" en vis-à-vis de chaque ligne en anomalie
- Implémenter le bouton d'action principal "Activer la sélection" avec message de confirmation et jauge de progression
- Actualiser en temps réel les compteurs du tableau de bord (produits en attente, activés, bloqués)
# critère d'acceptation
- [ ] Le Superadmin peut cocher les lots ou éléments à activer et lancer l'activation globale en un clic
- [ ] En présence d'une anomalie rouge, l'interface affiche une notification proéminente précisant les produits en défaut
- [ ] Le Superadmin peut cliquer sur "Régénérer" directement depuis la liste sans recharger la page
- [ ] Suite à l'activation, la liste s'actualise avec les badges verts "Activé - En stock"

---

# Titre : Tâche 5.1 - Modélisation de l'entrepôt, du contrôle d'inventaire et des pièces de preuve
# description
Cette tâche met en place le modèle de données nécessaire pour tracer les réceptions physiques en entrepôt et documenter les contrôles de conformité terrain. Elle structure les entités `Entrepot`, `ControleInventaire` et `PiecePreuve`.
# taches technique
- Créer la table `Entrepot` : `id` (UUID), `nom`, `libelle_lieu`, `latitude` (FLOAT), `longitude` (FLOAT), `nom_contact`, `telephone_contact`
- Créer la table `ControleInventaire` : `id` (UUID), `type_controle`, `lieu_entrepot`, `nom_responsable`, `contact_responsable`, `latitude`, `longitude`, `score_risque` ('vert', 'orange', 'rouge'), `statut` ('soumis', 'conforme', 'anomalie', 'resolu'), `date_creation`
- Créer la table `PiecePreuve` : `id` (UUID), `type_source` ('inventaire', 'transfert', 'distribution'), `url_fichier`, `type_mime`, `date_capture`
- Mettre en place les clés étrangères liant `ControleInventaire` à `Entrepot`, aux `Produit` contrôlés et aux `PiecePreuve` associées
- Appliquer les migrations de base de données
# critère d'acceptation
- [ ] Les tables `entrepots`, `controles_inventaire` et `pieces_preuve` sont créées avec leurs index relationnels
- [ ] Une pièce de preuve peut être associée de manière polymorphique ou directe à un contrôle d'inventaire
- [ ] Les coordonnées géographiques (latitude, longitude) sont persistées avec une précision suffisante (décimales GPS standard)
- [ ] Les contraintes d'intégrité empêchent la suppression d'un entrepôt hébergeant des inventaires actifs

---

# Titre : Tâche 5.2 - Formulaire Mobile de réception d'inventaire avec coordonnées GPS et photos
# description
Cette tâche développe sur l'application Mobile l'écran de saisie d'inventaire de réception utilisé par le Responsable Stock à l'arrivée des équipements. L'écran interagit avec les capteurs matériels pour capturer la géolocalisation GPS et enregistrer des photographies justificatives.
# taches technique
- Développer l'écran React Native de saisie d'inventaire : sélection de l'entrepôt récepteur, nom et téléphone du contact
- Intégrer le module de géolocalisation (`expo-location` ou react-native-geolocation) avec demande d'autorisation et relevé automatique des coordonnées GPS courantes
- Intégrer le module caméra (`expo-camera` / react-native-vision-camera) pour la prise de vue obligatoire de l'état des colis et des étiquettes
- Mettre en place la prévisualisation des photos capturées avec possibilité de les supprimer ou de les reprendre
- Bloquer le bouton de soumission si les coordonnées GPS sont indisponibles ou si aucune photo n'est prise
# critère d'acceptation
- [ ] Le Responsable Stock peut renseigner son nom, son contact et sélectionner l'entrepôt dans une liste déroulante
- [ ] La position GPS (latitude et longitude) est prélevée automatiquement par l'application sans saisie manuelle possible
- [ ] L'application impose la capture d'au moins une photo nette des équipements réceptionnés
- [ ] L'utilisateur peut prévisualiser les clichés avant d'envoyer l'inventaire

---

# Titre : Tâche 5.3 - Endpoint de soumission, validation des champs obligatoires et historisation
# description
Cette tâche crée le service d'API traitant la réception des inventaires mobiles. Elle valide la complétude des données, téléverse les fichiers photos vers le stockage persistant, historise la soumission et notifie les acteurs concernés.
# taches technique
- Configurer l'endpoint REST multipart `POST /api/v1/inventory/reception`
- Valider le DTO de soumission : présence des identifiants d'entrepôt, coordonnées du responsable, coordonnées GPS valides et fichiers images présents
- Sauvegarder les fichiers images dans le stockage d'objets et insérer les métadonnées correspondantes dans `PiecePreuve`
- Créer l'enregistrement dans `ControleInventaire` avec statut initial `soumis` et horodatage serveur
- Émettre un événement interne d'inventaire soumis pour déclencher le contrôle automatique
# critère d'acceptation
- [ ] L'endpoint reçoit avec succès les données de formulaire et les images transmises par le terminal mobile
- [ ] Si un champ obligatoire ou le fichier photo est manquant, l'API renvoie une erreur 400 détaillée
- [ ] Les images sont stockées de façon sécurisée et leurs URLs sont enregistrées dans la table `PiecePreuve`
- [ ] L'inventaire est historisé avec son horodatage de réception certifié côté serveur

---

# Titre : Tâche 5.4 - Algorithme de scoring de risque et classification (Conforme / Mineur / Majeur)
# description
Cette tâche implémente l'algorithme d'évaluation automatique de conformité appliqué à chaque inventaire reçu. Il analyse la cohérence spatiale (distance entre position GPS déclarée et localisation théorique de l'entrepôt), l'exhaustivité des pièces justificatives et l'état déclaré pour attribuer un score de risque.
# taches technique
- Développer la méthode `calculerScoreRisque(inventaire)` dans `ControleInventaireService`
- Implémenter le calcul de distance géodésique (formule de Haversine) entre les coordonnées GPS de l'inventaire et celles de l'entrepôt de référence
- Définir les critères de scoring :
  - Distance <= 200m et preuves complètes -> Vert (Conforme)
  - Distance entre 200m et 1000m ou justificatif incomplet -> Orange (Risque mineur)
  - Distance > 1000m, absence de preuves probantes ou incohérence de stock -> Rouge (Risque majeur)
- Enregistrer le score calculé et mettre à jour le statut du contrôle (`conforme`, `anomalie`)
- Créer automatiquement une `AlerteAnomalie` si le résultat est classé Rouge ou Orange
# critère d'acceptation
- [ ] Tout inventaire soumis est évalué automatiquement en moins d'une seconde par l'algorithme
- [ ] Un inventaire réalisé sur le site exact de l'entrepôt avec toutes ses photos est classé en Vert (Conforme)
- [ ] Un écart géographique significatif déclenche automatiquement la notation Orange ou Rouge
- [ ] Un score Rouge génère immédiatement une alerte critique enregistrée en base et notifiée au système

---

# Titre : Tâche 5.5 - Tableau de bord Superadmin de traitement et résolution des anomalies d'inventaire
# description
Cette tâche conçoit sur le portail Web Superadmin l'interface d'investigation et de traitement des anomalies issues des réceptions d'inventaire. Le Superadmin peut consulter les preuves photographiques, analyser la géolocalisation sur carte, et enregistrer les conclusions de régularisation.
# taches technique
- Développer l'écran de consultation des anomalies d'inventaire sous React
- Intégrer une visionneuse de photos haute définition permettant d'inspecter les pièces de preuve
- Afficher un composant cartographique comparant la position GPS de capture et l'emplacement théorique de l'entrepôt
- Implémenter le formulaire de résolution avec saisie des commentaires d'investigation et choix de la décision (Validé après régularisation / Rejeté)
- Créer l'endpoint REST `POST /api/v1/inventory/:id/resolve` mettant à jour le statut de l'anomalie (`resolu`) et consignant l'historique réglé (`marquerCommeTraite()`)
# critère d'acceptation
- [ ] Le Superadmin visualise la liste des inventaires classés en risque Orange et Rouge
- [ ] En cliquant sur une anomalie, le Superadmin accède aux photos, aux coordonnées GPS et à la carte interactive
- [ ] Le Superadmin peut saisir un compte-rendu explicatif et cliquer sur "Traiter et clôturer l'anomalie"
- [ ] L'anomalie passe au statut résolu et l'historique de régularisation est conservé avec l'identité du Superadmin et la date de clôture

---

# Titre : Tâche 6.1 - Moteur de recherche produit par numéro de série et scanner caméra QR code
# description
Cette tâche met en place les outils d'identification et de recherche rapide d'un équipement. Elle fournit un endpoint de recherche multi-critères, une barre de recherche textuelle avec auto-complétion, ainsi qu'un composant de scan vidéo du QR code via la caméra sur le Web et le Mobile.
# taches technique
- Créer l'endpoint REST `GET /api/v1/products/search?q={query}` interrogeant par numéro de série ou code QR
- Développer le composant de recherche textuelle avec debounce sur l'application Web
- Intégrer le lecteur de QR code par webcam sur le Web (librairie `html5-qrcode`)
- Développer l'écran de scan caméra dédié sur l'application Mobile (utilisation de `expo-barcode-scanner` ou `vision-camera`)
- Rediriger automatiquement l'interface vers la fiche détaillée du produit dès reconnaissance du code
# critère d'acceptation
- [ ] La saisie d'un numéro de série partiel ou complet retourne instantanément les fiches correspondantes
- [ ] Le scan d'un QR code physique via la caméra du smartphone ouvre directement la fiche produit associée
- [ ] Le scan d'un QR code via la webcam sur l'application Web fonctionne sans délai perceptible
- [ ] Si le code scanné n'est rattaché à aucun produit existant, un message explicite "Produit non trouvé" s'affiche

---

# Titre : Tâche 6.2 - Intégration Dolibarr pour la récupération synchrone de la fiche produit descriptive
# description
Cette tâche connecte la consultation de la fiche produit dans PHAOS avec le module catalogue de Dolibarr. Elle interroge l'API Dolibarr pour extraire les métadonnées descriptives et commerciales à jour du produit et les fusionne avec les données de traçabilité internes.
# taches technique
- Développer la méthode `recupererFicheProduit(idProduitDolibarr)` dans `DolibarrApiClient`
- Implémenter un cache en mémoire (Redis ou cache applicatif TTL 5 minutes) pour limiter les appels répétés à l'API Dolibarr
- Gérer les cas de disparité ou d'indisponibilité de Dolibarr en affichant les données locales PHAOS avec un indicateur d'information
- Développer le service d'agrégation consolidant attributs physiques PHAOS et données signalétiques Dolibarr
- Créer l'endpoint REST `GET /api/v1/products/:id/details`
# critère d'acceptation
- [ ] L'affichage de la fiche produit inclut les informations commerciales à jour extraites de Dolibarr (libellé, description, prix de référence)
- [ ] La consultation utilise le cache pour éviter d'interroger Dolibarr à chaque rafraîchissement d'écran
- [ ] En cas de coupure de service de l'API Dolibarr, la fiche produit reste consultable avec les données internes de PHAOS sans générer d'erreur bloquante

---

# Titre : Tâche 6.3 - Reconstitution de l'historique chronologique des mouvements et traçabilité
# description
Cette tâche assemble la chronologie complète du cycle de vie d'un équipement. Elle reconstitue l'ensemble des événements survenus depuis son importation : génération du QR, inventaire initial, transferts inter-entrepôts, contrôles subis et distribution finale.
# taches technique
- Développer le service de traçabilité unitaire `ProductHistoryService`
- Écrire la requête combinée agrégeant chronologiquement les tables `LotImport`, `ControleInventaire`, `Transfert` et `Distribution` associées au produit
- Structurer le format de retour : horodatage, nature de l'événement, acteur responsable, localisation, statut résultant et liens vers les pièces de preuve
- Développer le composant visuel de Timeline sur le Web et le Mobile avec pictogrammes distincts selon la nature de l'opération
# critère d'acceptation
- [ ] La fiche produit présente une frise chronologique détaillée listant chaque événement depuis la création du produit
- [ ] Chaque étape de la timeline mentionne l'auteur de l'action, la date précise et le statut pris par le produit
- [ ] Les éventuelles anomalies et résolutions survenues sur le produit apparaissent distinctement dans l'historique
- [ ] L'utilisateur peut cliquer sur une étape pour consulter les pièces de preuve associées (photos, bordereaux)

---

# Titre : Tâche 6.4 - Cartographie interactive des points de passage, entrepôts et points de distribution
# description
Cette tâche intègre un composant cartographique géographique interactif basé sur Leaflet et OpenStreetMap au sein de la consultation produit. Elle positionne les coordonnées GPS de chaque étape physique franchie par le produit (entrepôt d'accueil, étapes de transfert, point de vente et bénéficiaire final) et affiche les indicateurs de couverture territoriale.
# taches technique
- Intégrer un composant cartographique basé sur Leaflet et OpenStreetMap sur l'application Web
- Afficher les points de passage du foyer amélioré : marqueur d'origine (entrepôt), points de transit et marqueur de distribution finale
- Dessiner la ligne de trajet reliant chronologiquement les différentes coordonnées GPS et afficher les agrégats territoriaux
- Ajouter des infobulles interactives sur chaque marqueur récapitulant la date, le lieu de l'opération et les indicateurs territoriaux
- Ajouter des filtres interactifs par entreprise, statut, modèle et période pour consulter les données géographiques
# critère d'acceptation
- [ ] La carte géographique OpenStreetMap s'affiche correctement sur la fiche du produit dès lors que des coordonnées GPS existent
- [ ] Les différents points de passage sont géolocalisés avec des marqueurs distincts (entrepôt vs lieu de distribution)
- [ ] Le clic sur un marqueur affiche une infobulle indiquant l'événement, la date, le responsable et les indicateurs territoriaux
- [ ] La carte s'adapte automatiquement (zoom / cadrage) pour englober l'ensemble des points du parcours
- [ ] Les filtres actualisent les données géographiques affichées sur la carte

---

# Titre : Tâche 6.5 - Cloisonnement des données par organisation et vues adaptées Web / Mobile
# description
Cette tâche implémente le contrôle d'accès strict sur la consultation des fiches produits afin d'assurer l'isolation des données entre entreprises partenaires. Elle adapte également la présentation de l'information selon le terminal utilisé (vue analytique riche sur Web, vue synthétique épurée sur Mobile).
# taches technique 
- Implémenter un filtre de sécurité au niveau du service produit vérifiant si l'utilisateur connecté est rattaché à l'entreprise propriétaire du produit
- Autoriser le Superadmin à consulter l'ensemble des produits de toutes les organisations
- Restreindre le Responsable d'entreprise et ses agents à la seule consultation des produits de leur structure
- Concevoir l'écran Web : tableau de bord multi-onglets (Spécifications, Historique, Carte, Documents)
- Concevoir l'écran Mobile : affichage synthétique avec accès direct au statut courant et bouton d'action contextuel
# critère d'acceptation
- [ ] Un Responsable d'entreprise ne peut en aucun cas afficher la fiche d'un produit appartenant à une autre entreprise (retour 403)
- [ ] Le Superadmin dispose d'un accès sans restriction à l'ensemble du parc de produits
- [ ] L'affichage sur smartphone est lisible, fluide et met en avant les informations essentielles (numéro de série, statut actuel, lieu)
- [ ] L'affichage sur grand écran fournit les détails analytiques complets et la cartographie plein format

---

# Titre : Tâche 7.1 - Modélisation des flux de distribution et gestion des canaux (gratuit / subventionné)
# description
Cette tâche modélise la persistance de l'acte de distribution finale des foyers améliorés aux ménages bénéficiaires. Elle gère la distinction métier fondamentale entre la distribution gratuite (programmes d'aide) et la distribution subventionnée (avec contrepartie financière et statut de paiement).
# taches technique
- Créer la table `Distribution` : `id` (UUID), `canal` ('gratuit', 'subventionne'), `beneficiaire`, `nom_projet`, `type_projet`, `responsable_financement`, `responsable_distributeur`, `region`, `commune`, `district`, `prix` (FLOAT, nullable), `statut_paiement` ('non_applicable', 'en_attente', 'paye'), `latitude`, `longitude`, `date_distribution`
- Lier la table `Distribution` en relation 1-à-1 avec le `Produit` distribué
- Lier la table `Distribution` à ses `PiecePreuve` (photos du bénéficiaire, fiche d'émargement)
- Définir les contraintes d'intégrité : `prix` et `statut_paiement` obligatoires si `canal = 'subventionne'`
- Appliquer les migrations de schéma
# critère d'acceptation
- [ ] La table `distributions` est créée avec l'ensemble des attributs géographiques, financiers et relationnels
- [ ] Les contraintes en base interdisent d'enregistrer une distribution subventionnée sans prix spécifié
- [ ] Un produit ne peut être rattaché qu'à une seule distribution active
- [ ] Les pièces justificatives sont rattachées sans ambiguïté à la transaction de distribution

---

# Titre : Tâche 7.2 - Formulaire Mobile dynamique de distribution avec sélection du canal et saisie du prix
# description
Cette tâche crée sur l'application Mobile le formulaire d'enregistrement de distribution utilisé par l'Agent terrain. L'interface s'adapte dynamiquement selon le canal de distribution sélectionné par l'agent, affichant ou masquant les champs financiers de manière fluide.
# taches technique
- Développer l'écran de distribution sur l'application Mobile React Native
- Intégrer un sélecteur de canal bien visible : boutons à bascule "Distribution Gratuite" / "Distribution Subventionnée"
- Implémenter le comportement conditionnel : si "Subventionné" est coché, faire apparaître les champs obligatoires "Prix convenu" et "Paiement acquitté"
- Saisir les informations d'identification du bénéficiaire (nom, prénom, pièce d'identité, localité)
- Intégrer le scan du QR code du produit à distribuer directement depuis le formulaire pour association automatique
# critère d'acceptation
- [ ] L'Agent terrain peut basculer facilement entre le mode gratuit et le mode subventionné
- [ ] En mode gratuit, les champs de prix et de paiement sont masqués et non requis
- [ ] En mode subventionné, l'application oblige l'agent à renseigner le montant payé et à cocher l'encaissement avant soumission
- [ ] Le scan du QR code remplit automatiquement la référence de l'équipement dans le formulaire

---

# Titre : Tâche 7.3 - Acquisition automatique des coordonnées GPS et téléversement des preuves terrain
# description
Cette tâche intègre la collecte automatique et infalsifiable des preuves de distribution terrain sur le terminal mobile. Elle enregistre la position GPS exacte du point de remise et gère la capture de la photographie de l'équipement remis au bénéficiaire.
# taches technique
- Déclencher l'acquisition GPS automatique en haute précision dès l'ouverture du formulaire de distribution
- Verrouiller les coordonnées géographiques pour empêcher toute modification manuelle par l'agent
- Intégrer la capture photo de la remise (bénéficiaire avec le foyer amélioré et fiche d'émargement signée)
- Compresser les images côté client avant téléversement pour économiser la bande passante mobile
- Associer l'horodatage strict généré par l'appareil et validé par le serveur
# critère d'acceptation
- [ ] Les coordonnées GPS sont récupérées automatiquement par le smartphone lors de l'enregistrement
- [ ] L'utilisateur ne dispose d'aucun moyen de modifier manuellement la latitude et la longitude capturées
- [ ] La soumission est bloquée tant qu'au moins une photo justificative n'a pas été capturée
- [ ] Les fichiers photos sont compressés et téléversés avec succès vers le serveur

---

# Titre : Tâche 7.4 - Exécution transactionnelle de la distribution : décrémentation stock et statut distribué
# description
Cette tâche implémente la logique d'enregistrement de la distribution au niveau de l'API. Elle garantit l'atomicité de la transaction : persistance de la distribution, décrémentation immédiate du stock de l'entrepôt d'origine, et passage irréversible du QR code et du produit au statut « distribué ».
# taches technique
- Créer l'endpoint REST transactionnel `POST /api/v1/distributions`
- Vérifier préalablement que le produit ciblé est bien au statut `en_stock` et que son QR code est `active`
- Rejeter immédiatement avec une erreur 409 (Conflict) tout produit déjà distribué
- Exécuter dans une transaction de base de données :
  - L'insertion de l'enregistrement `Distribution` et des pièces de preuve
  - La décrémentation du stock disponible au niveau de l'entrepôt / point de départ
  - La mise à jour du `Produit` : `statut_stock = 'distribue'`
  - La mise à jour du `CodeQR` : `statut = 'distribue'`
- Émettre un événement d'audit de distribution confirmée
# critère d'acceptation
- [ ] La transaction réussie enregistre la distribution et met à jour les statuts en une seule opération indivisible
- [ ] Le stock disponible de l'entrepôt émetteur est décrémenté d'une unité
- [ ] Le produit et son QR code passent tous deux au statut `distribue`
- [ ] Toute tentative ultérieure de distribuer à nouveau le même équipement est formellement bloquée avec un message explicite

---

# Titre : Tâche 7.5 - Gestion du cache local et synchronisation des distributions en mode hors-ligne
# description
Cette tâche dote l'application Mobile d'un mécanisme de tolérance aux pannes réseau permettant aux agents d'enregistrer des distributions dans des zones blanches sans connexion internet, avec synchronisation automatique différée dès le retour du réseau.
# taches technique
- Mettre en place une base de données locale sur le mobile (WatermelonDB ou SQLite via Expo SQLite)
- Développer la file d'attente de synchronisation locale (Offline Action Queue) stockant les soumissions de distribution et les photos en local
- Écouter les changements d'état du réseau via `@react-native-community/netinfo`
- Développer le service de synchronisation d'arrière-plan rejouant automatiquement les distributions en attente dès que la connectivité est rétablie
- Afficher un indicateur visuel de synchronisation (nombre de dossiers en attente d'envoi) sur le bandeau de l'application mobile
# critère d'acceptation
- [ ] L'Agent terrain peut finaliser une saisie de distribution même si le smartphone est en mode avion ou hors de portée réseau
- [ ] Les données de distribution et les photos restent sauvegardées localement de manière sécurisée
- [ ] Dès que la connexion internet est rétablie, l'application synchronise automatiquement les données avec le serveur sans intervention manuelle
- [ ] Une fois la synchronisation terminée, l'agent reçoit une notification de confirmation et la file d'attente locale est purgée

---

# Titre : Tâche 8.1 - Modélisation de l'entité Transfert et gestion des unités en transit
# description
Cette tâche modélise la persistance des opérations logistiques de transfert de stock entre différents entrepôts. Elle définit l'entité `Transfert`, les statuts associés, les métadonnées de départ et d'arrivée, ainsi que le compteur d'unités en transit au niveau des produits.
# taches technique
- Créer la table `Transfert` : `id` (UUID), `entrepot_source_id`, `entrepot_destination_id`, `statut` ('initie', 'en_transit', 'reception_brouillon', 'valide', 'bloque', 'anomalie'), `quantite_expediee`, `quantite_recue`, `quantite_brouillon_deduction`, `latitude_expedition`, `longitude_expedition`, `date_expedition`, `latitude_reception`, `longitude_reception`, `date_reception`
- Lier la table `Transfert` à la liste des `Produit` concernés par le déplacement
- Ajouter la colonne `unites_en_transit` (integer) sur la table `Produit` ou `StockEntrepot`
- Définir les relations de clés étrangères vers la table `Entrepot` pour la source et la destination
- Générer et exécuter les migrations
# critère d'acceptation
- [ ] La table `transferts` est créée avec tous ses attributs de traçabilité spatio-temporelle
- [ ] Les liaisons vers les entrepôts source et destination sont intègres
- [ ] Le statut du transfert suit une machine à états stricte interdisant les sauts d'étapes non autorisés
- [ ] Les produits déplacés peuvent être associés en masse à un identifiant de transfert

---

# Titre : Tâche 8.2 - Déclaration mobile de départ de transfert avec photos du chargement et localisation GPS
# description
Cette tâche développe le flux mobile permettant à l'Agent expéditeur de déclarer le départ d'une expédition de produits. L'agent sélectionne les unités ou le lot transféré, prend des photos du chargement dans le véhicule, capture sa position GPS et valide le départ.
# taches technique
- Développer l'écran Mobile d'initiation de transfert avec choix de l'entrepôt de destination
- Permettre la sélection des produits à expédier par scan successif de leurs QR codes ou par sélection de lot
- Imposer la prise de vue photographique des équipements chargés et du bon d'enlèvement
- Capturer automatiquement la géolocalisation GPS du point d'expédition
- Créer l'endpoint REST `POST /api/v1/transfers/ship` passant les produits au statut `en_cours_de_transfert` et incrémentant le compteur `unites_en_transit`
# critère d'acceptation
- [ ] L'Agent expéditeur peut scanner la liste des équipements composant l'expédition
- [ ] L'application capture la position GPS d'expédition et exige au moins une photo du chargement
- [ ] Dès confirmation du départ, les produits concernés passent au statut `en_cours_de_transfert`
- [ ] Le tableau de bord affiche les quantités correspondantes sous le libellé « Unités en transit »

---

# Titre : Tâche 8.3 - Déclaration mobile de réception et génération de la quantité à déduire en état brouillon
# description
Cette tâche développe l'étape de réception sur le terminal mobile de l'Agent destinataire. À l'arrivée des marchandises, l'agent scanne les colis reçus, prend des photos de déchargement, et enregistre la quantité effectivement constatée, que le système consigne sous statut provisoire de « brouillon ».
# taches technique
- Développer l'écran Mobile de déclaration de réception de transfert
- Permettre à l'agent destinataire de sélectionner le transfert en transit attendu
- Scanner les QR codes des équipements reçus et compter la quantité physique constatée
- Enregistrer les photos de déchargement et la position GPS du lieu de réception
- Créer l'endpoint REST `POST /api/v1/transfers/receive` stockant la `quantite_recue` et plaçant la valeur dans `quantite_brouillon_deduction` avec le statut `reception_brouillon`
# critère d'acceptation
- [ ] L'Agent destinataire peut ouvrir le dossier de transfert correspondant à l'expédition reçue
- [ ] L'agent scanne et valide la quantité de foyers effectivement réceptionnés
- [ ] La quantité saisie est stockée en base en tant que quantité de déduction « brouillon »
- [ ] Le stock définitif de l'entrepôt n'est pas encore modifié à ce stade de l'opération

---

# Titre : Tâche 8.4 - Interface Web Superadmin de rapprochement et contrôle de cohérence expédition / réception
# description
Cette tâche conçoit l'écran de contrôle sur le portail Web Superadmin. Elle met en vis-à-vis la quantité déclarée lors de l'expédition et la quantité constatée lors de la réception enregistrée en brouillon, offrant au gestionnaire un outil de rapprochement visuel immédiat.
# taches technique
- Développer l'interface de revue des transferts en attente de validation sous React
- Créer un tableau comparatif mettant en regard : `quantite_expediee`, `quantite_recue` (brouillon) et écart calculé
- Afficher les photos de l'expédition et les photos de la réception côte à côte pour comparaison visuelle
- Afficher les coordonnées GPS et dates des deux opérations
- Proposer deux boutons d'action conditionnels : "Valider le transfert" (si écart = 0) et "Déclarer une anomalie d'écart" (si écart != 0)
# critère d'acceptation
- [ ] Le Superadmin visualise l'ensemble des transferts arrivés à destination avec le statut `reception_brouillon`
- [ ] L'écran met clairement en évidence la concordance ou le delta entre stock expédié et stock reçu
- [ ] Les justificatifs visuels et géographiques des deux agents sont directement consultables
- [ ] Le système indique par un badge vert si les stocks sont parfaitement cohérents ou par un badge orange/rouge en cas d'écart

---

# Titre : Tâche 8.5 - Procédure de validation nominale et mise à jour automatique des stocks source et cible
# description
Cette tâche réalise la validation finale d'un transfert lorsque les stocks reçus correspondent exactement aux quantités expédiées. Elle opère l'ajustement comptable et physique définitif des stocks entre l'entrepôt de départ et l'entrepôt d'arrivée.
# taches technique
- Développer l'endpoint REST transactionnel `POST /api/v1/transfers/:id/validate`
- Vérifier que `quantite_expediee === quantite_recue` et que le statut est `reception_brouillon`
- Exécuter la double écriture de stock au sein d'une transaction de base de données :
  - Décrémenter définitivement le stock de l'entrepôt source
  - Incrémenter le stock de l'entrepôt destination
  - Remettre à zéro les `unites_en_transit` associées
  - Passer le statut des produits à `en_stock` (rattachés au nouvel entrepôt)
  - Passer le statut du transfert à `valide`
- Clôturer le dossier de transfert et consigner la date de validation
# critère d'acceptation
- [ ] Le Superadmin peut valider le transfert en un clic lorsque le stock reçu est conforme au brouillon
- [ ] Le stock de l'entrepôt source est décrémenté et celui de l'entrepôt de destination est incrémenté de façon strictement atomique
- [ ] Le compteur d'unités en transit est soldé à zéro
- [ ] L'historique du transfert passe définitivement au statut `valide`

---

# Titre : Tâche 8.6 - Moteur de détection des écarts de quantité et déclenchement d'alerte d'anomalie
# description
Cette tâche intervient lorsqu'une divergence est constatée entre la quantité expédiée et la quantité réceptionnée. Elle instancie une anomalie formelle, déclenche le moteur de contrôle automatique de risque et notifie les responsables d'une rupture de traçabilité logistique.
# taches technique
- Développer le détecteur d'incohérence `detecterEcartTransfert(transfert)` comparant expédié et reçu
- Calculer le volume et le sens du delta (unités manquantes ou excédentaires non justifiées)
- Créer l'enregistrement `AlerteAnomalie` avec le type `ECART_TRANSFERT_STOCK`, gravité `grave` et couleur `rouge`
- Passer le statut du transfert à `anomalie` et figer toute modification automatique des stocks
- Déclencher le moteur de scoring de risque et notifier immédiatement le Superadmin
# critère d'acceptation
- [ ] Dès qu'un écart de quantité est détecté, le système génère immédiatement une alerte anomalie rouge
- [ ] Le transfert bascule à l'état `anomalie` et aucun mouvement de stock définitif n'est appliqué
- [ ] L'alerte détaille précisément le nombre d'unités manquantes ou surnuméraires constatées
- [ ] Le Superadmin reçoit une notification prioritaire sur sa console de supervision

---

# Titre : Tâche 8.7 - Procédures d'arbitrage Superadmin : régularisation des stocks ou blocage définitif
# description
Cette tâche offre au Superadmin les outils d'arbitrage pour résoudre une anomalie d'écart de stock sur un transfert. Deux issues sont possibles : soit l'anomalie est instruite et validée avec régularisation comptable des stocks, soit l'opération est jugée non conforme et le transfert est définitivement bloqué.
# taches technique
- Développer l'endpoint REST de régularisation `POST /api/v1/transfers/:id/resolve` :
  - Ajuster les stocks réels selon la décision arbitrée par le Superadmin
  - Clôturer l'anomalie (`marquerCommeTraite()`) et enregistrer le procès-verbal de régularisation
- Développer l'endpoint REST de blocage `POST /api/v1/transfers/:id/block` :
  - Bloquer définitivement l'action et passer le statut du transfert à `bloque`
  - Verrouiller les unités en litige pour empêcher toute remise en circulation
  - Maintenir l'alerte active dans le registre des contentieux logistiques
- Concevoir dans l'application Web les composants d'arbitrage avec saisie obligatoire d'une justification textuelle
# critère d'acceptation
- [ ] Le Superadmin peut instruire l'écart en consultant l'ensemble des pièces et déclarations des agents
- [ ] En cas de régularisation acceptée, le Superadmin saisit le motif, les stocks sont ajustés conformément à la décision et l'anomalie est marquée comme traitée
- [ ] En cas de rejet, le Superadmin clique sur "Bloquer le transfert" : le statut passe irrévocablement à `bloque`
- [ ] Aucun produit rattaché à un transfert bloqué ne peut être distribué ou remis en mouvement tant que le litige n'est pas formellement levé
