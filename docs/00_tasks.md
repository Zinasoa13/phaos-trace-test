# Titre : Module 1 - Gestion des comptes, rôles et authentification
# description
Ce module assure la création, la sécurisation et la gestion des comptes utilisateurs au sein de la plateforme PHAOS TRACE. Il permet au Superadmin (sur l'interface Web) de créer les comptes des Responsables d'entreprise et des Bailleurs, en synchronisant automatiquement les entités correspondantes avec l'API Dolibarr (création et gestion des Tiers/Clients). Le système PHAOS valide la complétude des champs obligatoires, génère un mot de passe sécurisé haché via bcrypt, délivre des jetons d'authentification JWT pour les sessions, et permet la copie directe du mot de passe temporaire pour transmission à l'utilisateur. Il orchestre également l'authentification multi-rôles et la redirection conditionnelle vers les interfaces dédiées (Web Superadmin/Entreprise ou Mobile Agent/Stock).
# taches technique
- Modéliser et créer la table `Utilisateur` (id UUID, nom_utilisateur, email, mot_de_passe_hash, role, sous_role, dolibarr_tiers_id, est_actif, date_creation)
- Développer le service d'intégration Dolibarr `TiersDolibarrService` pour la synchronisation bidirectionnelle des Tiers/Clients via l'API REST de Dolibarr
- Créer l'endpoint REST sécurisé `POST /api/v1/auth/users` réservé au Superadmin avec validation stricte des DTOs (class-validator)
- Développer l'utilitaire de génération aléatoire de mots de passe robustes et le hachage sécurisé avec `bcrypt`
- Implémenter le service d'authentification `POST /api/v1/auth/login` avec vérification des identifiants et émission de tokens signés JWT contenant l'identifiant, le rôle et le sous-rôle
- Mettre en place les guards d'authentification globale et de contrôle d'accès basé sur les rôles (`JwtAuthGuard`, `RolesGuard`)
- Développer sur l'application Web le formulaire de création de compte Superadmin avec composant de copie rapide du mot de passe dans le presse-papier
- Implémenter le routage et la redirection dynamique post-connexion selon le profil (Superadmin vers dashboard central, Responsable vers vue entreprise, Agent vers terminal mobile)
- Développer les fonctions de déconnexion et d'invalidation de session (`deconnexion()`)
# critère d'acceptation
- [ ] Le Superadmin peut créer un compte pour un Responsable d'entreprise ou un Bailleur depuis l'interface d'administration Web
- [ ] La soumission est rejetée avec un message explicite si un champ obligatoire est manquant ou invalide
- [ ] La création du compte déclenche automatiquement un appel vers l'API Dolibarr pour créer ou synchroniser le Tiers/Client correspondant
- [ ] Le mot de passe généré est persisté en base de données exclusivement sous sa forme hachée avec bcrypt
- [ ] Le mot de passe temporaire en clair est présenté au Superadmin avec un bouton de copie rapide dans le presse-papier
- [ ] L'utilisateur peut se connecter avec son identifiant et son mot de passe sur le Web ou sur le Mobile selon ses habilitations
- [ ] Un jeton JWT valide et signé est retourné à chaque authentification réussie
- [ ] L'utilisateur est automatiquement redirigé vers l'interface et le tableau de bord correspondant à son rôle après authentification
- [ ] Une tentative de connexion avec des identifiants erronés ou sur un compte inactif est rejetée avec un code d'erreur 401/403

---

# Titre : Module 2 - Importation et structuration des produits / lots (Excel)
# description
Ce module permet au Superadmin d'intégrer des volumes importants de foyers améliorés et équipements via l'importation de fichiers tabulaires Excel (.xlsx / .csv). Le système PHAOS historise chaque téléversement (avec calcul et archivage de l'empreinte numérique SHA-256 du fichier), extrait et mappe les colonnes vers le modèle de données interne, et génère automatiquement les numéros de série uniques ainsi que les codes de lots structurés selon les caractéristiques techniques. Un moteur de règles exécute un contrôle automatique de conformité et calcule un scoring de risque. Le Superadmin peut visualiser le tableau pré-importé dans l'interface Web, corriger ou éditer des lignes à la volée, puis sauvegarder localement les données avant génération des identifiants QR.
# taches technique
- Modéliser et créer les tables `LotImport`, `LotProduit` et `Produit` avec l'ensemble des attributs techniques (matériau, combustible, rendement, dimensions, etc.)
- Implémenter l'endpoint REST multipart `POST /api/v1/imports/excel` pour la réception des fichiers Excel
- Développer le service de traitement tabulaire (utilisant `exceljs`) avec calcul de hash SHA-256 et consignation de l'historique dans `LotImport`
- Développer le processeur de mapping des colonnes et de normalisation des attributs produits
- Implémenter le générateur automatique de numéros de série séquentiels uniques et de codes de lots (`genererCodeLot()`) basés sur la signature des spécifications
- Développer le moteur de contrôle automatique validant la cohérence des plages numériques (rendement, économie de combustible, dimensions) et calculant le score de conformité
- Créer les endpoints REST de consultation et d'édition en ligne `GET /api/v1/imports/:id/rows` et `PATCH /api/v1/imports/rows/:rowId`
- Développer le composant Web d'upload avec glisser-déposer, jauge de progression et tableau interactif éditable
- Implémenter la sauvegarde locale intermédiaire et la validation finale du lot avant passage à l'étape suivante
# critère d'acceptation
- [ ] Le Superadmin peut téléverser un fichier Excel contenant la liste des produits et de leurs caractéristiques
- [ ] Le système enregistre l'historique de l'upload avec le nom du fichier, son empreinte SHA-256 et le nombre de lignes importées
- [ ] Les données importées sont automatiquement mappées et dotées d'un numéro de série unique et d'un code de lot généré
- [ ] Le contrôle automatique évalue les données et signale les valeurs manquantes ou hors tolérances
- [ ] Le Superadmin visualise l'intégralité du tableau de données sur l'application Web avec mise en évidence des incohérences
- [ ] Le Superadmin peut modifier et corriger directement les valeurs d'une ligne du tableau avant confirmation
- [ ] La sauvegarde locale intermédiaire enregistre les ajustements apportés sans corrompre les numéros de série attribués
- [ ] Les produits validés sont sauvegardés en base avec leur statut initial prêt pour l'attribution des QR codes

---

# Titre : Module 3 - Génération et synchronisation des QR codes
# description
Ce module assure la création et l'attribution des identifiants QR codes pour chaque produit issu de l'importation. Le système PHAOS génère pour chaque numéro de série un QR code unique (chaîne encodée et image matricielle/vectorielle) via son API QR interne. Les codes sont enregistrés en base avec le statut initial « non-attribué ». En parallèle, le système PHAOS synchronise les fiches produits vers l'API Dolibarr (transmission de la référence, du libellé, du prix et des attributs techniques, en excluant le QR code qui demeure exclusivement administré par PHAOS). Enfin, le Superadmin peut exporter et imprimer une planche PDF au format A4 prête pour l'étiquetage physique en atelier ou en usine.
# taches technique
- Modéliser et créer la table `CodeQR` (id UUID, code, url_image, statut, date_generation, date_activation) liée en relation un-à-un à `Produit`
- Implémenter le service de génération de QR codes (utilisant la librairie `qrcode`) produisant le code numérique et le fichier image PNG/SVG
- Mettre en place le stockage des images QR codes et la persistance des entités en base avec le statut initial `non-attribué`
- Implémenter le client API Dolibarr `FicheProduitDolibarrService` pour expédier les fiches descriptives vers Dolibarr sans inclure le QR code
- Créer l'endpoint REST batch `POST /api/v1/qrcodes/generate-batch` pour lancer la génération de masse
- Développer le service de mise en page et de génération PDF (utilisant `pdfkit` ou `puppeteer`) pour exporter des planches d'étiquettes prêtes à l'impression
- Développer l'endpoint REST `GET /api/v1/qrcodes/export-pdf` assurant le téléchargement du document PDF
- Concevoir l'interface Web permettant la prévisualisation des étiquettes et le déclenchement de l'exportation PDF
# critère d'acceptation
- [ ] Un QR code unique (code + image) est automatiquement généré pour chaque produit du lot importé
- [ ] Chaque QR code généré est persisté en base de données avec le statut « non-attribué »
- [ ] La fiche produit descriptive (sans QR code) est transmise et synchronisée avec succès dans le catalogue Dolibarr
- [ ] Le Superadmin peut prévisualiser et télécharger une planche PDF contenant les QR codes et leurs numéros de série associés
- [ ] Le document PDF généré respecte les dimensions et marges d'une grille d'étiquettes standard prête à l'impression
- [ ] Les dates et métadonnées de génération sont correctement historisées pour chaque étiquette créée

---

# Titre : Module 4 - Attribution, activation en masse et gestion des doublons QR
# description
Ce module sécurise l'entrée des produits dans le cycle de vie opérationnel en activant en masse les QR codes préalablement générés. Le Superadmin initie l'activation depuis l'application Web. Le système PHAOS exécute un contrôle rigoureux d'unicité et de détection de doublons : si un doublon ou un conflit de code est détecté, le QR code concerné est immédiatement passé au statut « bloqué » et une alerte grave de couleur rouge est générée dans le journal des anomalies. Le Superadmin peut alors cibler le produit en anomalie et déclencher la régénération d'un nouveau QR code propre. Si aucun doublon n'est décelé, les QR codes passent au statut « activé » et les produits correspondants basculent officiellement au statut « en stock / disponible ».
# taches technique
- Développer le service d'activation par lot `CodeQRService.activerEnMasse()` sous transaction de base de données ACID
- Implémenter l'algorithme de détection de doublons `verifierDoublon()` vérifiant la non-collision des chaînes QR et numéros de série
- Créer la table `AlerteAnomalie` (id UUID, type_anomalie, gravite, couleur, statut, description, date_detection, date_resolution)
- Implémenter la procédure de blocage immédiat (`bloquer()`) d'un QR code conflictuel et de création d'une alerte grave rouge
- Développer la fonctionnalité de régénération unitaire `regenerer()` pour un produit en échec avec réattribution d'une nouvelle clé QR
- Implémenter la mise à jour transactionnelle du statut des produits (`statut_stock = 'en_stock'`) lors de l'activation sans anomalie
- Créer les endpoints REST `POST /api/v1/qrcodes/activate-batch` et `POST /api/v1/qrcodes/:id/regenerate`
- Développer les composants d'interface Web : panneau d'activation en masse, badge visuel des alertes rouges et bouton de régénération ciblée
# critère d'acceptation
- [ ] Le Superadmin peut sélectionner une sélection ou l'ensemble des QR codes au statut « non-attribué » et lancer leur activation
- [ ] Le système contrôle automatiquement l'absence de doublons ou de conflits d'identifiants avant toute activation
- [ ] En présence d'un doublon, le système bloque immédiatement le QR code incriminé et stoppe son activation
- [ ] Une alerte grave de couleur rouge est consignée dans le gestionnaire d'anomalies en cas de conflit de code
- [ ] Le Superadmin peut inspecter le produit incriminé et déclencher la régénération d'un nouveau QR code valide
- [ ] En l'absence d'anomalie, tous les QR codes du lot passent au statut « activé »
- [ ] Les produits associés aux QR codes activés passent automatiquement au statut « en stock / disponible »

---

# Titre : Module 5 - Inventaire de réception et contrôle automatique / scoring de risque
# description
Ce module permet au Responsable Produit / Stock d'enregistrer sur le terrain la réception physique des équipements dans un entrepôt cible via l'application Mobile. L'agent saisit un inventaire complet incluant l'entrepôt d'accueil, le nom et contact du responsable, la capture obligatoire de photos justificatives (emballages, étiquettes), et le relevé automatique des coordonnées GPS. Dès réception de ces données, le système PHAOS historise la soumission, valide les champs requis, et lance un algorithme de contrôle automatique calculant un score de risque catégorisé en trois niveaux : Conforme (vert), Risque mineur (orange) ou Risque majeur (rouge). Les anomalies majeures sont notifiées au Superadmin sur le Web afin qu'il puisse instruire, corriger et clôturer l'incident avec traçabilité.
# taches technique
- Modéliser et créer les tables `Entrepot`, `ControleInventaire` et `PiecePreuve` avec leurs relations
- Implémenter l'intégration native de la géolocalisation GPS (latitude, longitude) sur l'application mobile React Native
- Développer le service de capture et d'upload des pièces de preuve photographiques (`PiecePreuveService`)
- Créer l'endpoint REST multipart `POST /api/v1/inventory/reception` pour la soumission d'inventaire
- Développer le moteur d'évaluation automatique et de calcul du score de risque (`calculerScoreRisque()`) basé sur la conformité géographique, la complétude des preuves et l'état des colis
- Implémenter la catégorisation automatique : vert (conforme), orange (risque mineur), rouge (risque majeur)
- Développer le système de notification et d'affichage des alertes d'inventaire sur le dashboard Superadmin Web
- Créer l'écran de traitement des anomalies sur le Web permettant au Superadmin de consigner les actions correctives et d'enregistrer l'historique réglé (`marquerCommeTraite()`)
# critère d'acceptation
- [ ] Le Responsable Produit / Stock peut créer et soumettre un inventaire de réception depuis l'application mobile
- [ ] L'application capture automatiquement la position GPS de l'appareil et impose la prise d'au moins une photo de preuve
- [ ] Le système valide la présence de l'entrepôt de destination et des coordonnées du responsable avant d'accepter l'inventaire
- [ ] Chaque inventaire est archivé avec un horodatage précis et ses photos associées dans la table `PiecePreuve`
- [ ] L'algorithme de contrôle automatique calcule et affecte immédiatement le score de risque (Vert / Orange / Rouge)
- [ ] Tout inventaire classifié en rouge (risque majeur) génère une alerte prioritaire visible sur le portail Web Superadmin
- [ ] Le Superadmin peut consulter les preuves, valider les mesures correctives et clôturer l'anomalie avec historisation

---

# Titre : Module 6 - Consultation et suivi des fiches produits
# description
Ce module offre une traçabilité unitaire complète et un suivi 360° pour chaque équipement enregistré dans le système. Accessible au Superadmin (sur le Web) et au Responsable d'entreprise (sur le Web et sur Mobile), il permet de rechercher un équipement par son numéro de série ou par scan caméra de son QR code. Le système PHAOS vérifie l'existence du produit, interroge l'API Dolibarr pour récupérer la fiche descriptive commerciale synchronisée, et consolide l'historique de tous les mouvements physiques (entrées en stock, transferts, distributions). L'interface affiche la fiche produit complète, la chronologie des opérations, la cartographie des points de passage / points de vente (PDV) avec coordonnées GPS, ainsi que les données des bénéficiaires finaux associés.
# taches technique
- Développer le scanner caméra de QR codes sur le Web (HTML5 QR Scanner) et sur le Mobile (Vision Camera / Expo Barcode)
- Implémenter l'endpoint REST de recherche multi-critères `GET /api/v1/products/search?q={query}` (par numéro de série ou chaîne QR)
- Développer l'endpoint d'agrégation `GET /api/v1/products/:id/details` compilant données PHAOS et données distantes Dolibarr
- Implémenter le service d'interrogation de l'API Dolibarr `recupererFicheProduit()` avec gestion de cache temporaire
- Développer le constructeur d'historique retraçant les mouvements de stock, changements de statuts et preuves rattachées
- Intégrer un composant cartographique dynamique (Mapbox / Leaflet) restituant les coordonnées GPS des transferts et de la distribution finale
- Mettre en place le cloisonnement des données assurant qu'un Responsable d'entreprise ne visualise que les produits et bénéficiaires de son organisation
- Développer les interfaces de consultation adaptées (vue détaillée multi-onglets sur Web, écran synthétique sur Mobile)
# critère d'acceptation
- [ ] Le Superadmin et le Responsable d'entreprise peuvent rechercher un produit par son numéro de série textuel
- [ ] L'application mobile et le Web permettent d'ouvrir directement la fiche détaillée par scan du QR code avec la caméra
- [ ] Une erreur explicite est retournée si le numéro de série ou le QR code scanné n'existe pas en base de données
- [ ] La vue détail affiche conjointement les spécifications techniques locales et les données commerciales issues de Dolibarr
- [ ] L'historique chronologique retrace l'intégralité des mouvements de stock et des changements d'état du produit
- [ ] La carte géographique affiche avec précision les points de passage, l'entrepôt de départ et le lieu de distribution finale
- [ ] Les règles d'isolation garantissent qu'un Responsable d'entreprise ne peut consulter que les produits affectés à son entité

---

# Titre : Module 7 - Distribution terrain (gratuite et subventionnée)
# description
Ce module outille les Agents terrain distributeurs pour consigner l'octroi définitif d'un foyer amélioré ou équipement à un bénéficiaire final via l'application Mobile. Il prend en charge deux canaux de distribution : la distribution gratuite (dans le cadre de programmes humanitaires ou subventionnés à 100 %) et la distribution subventionnée (impliquant une participation financière, avec saisie du prix convenu et attestation de paiement acquitté). L'application mobile capture automatiquement les coordonnées GPS au moment de la transaction, horodate l'opération et enregistre les pièces justificatives (photo de la remise au bénéficiaire, fiche signée). Dès confirmation, le système PHAOS décrémente le stock disponible du point d'origine et fait basculer de façon définitive le statut du produit et de son QR code à « distribué ».
# taches technique
- Modéliser et créer la table `Distribution` (id, canal, beneficiaire, nom_projet, type_projet, responsable_financement, responsable_distributeur, region, commune, district, prix, statut_paiement, latitude, longitude, date_distribution)
- Concevoir le formulaire de saisie mobile dynamique s'ajustant selon le canal choisi (affichage conditionnel du prix et du statut de paiement pour les distributions subventionnées)
- Implémenter le relevé GPS automatique non modifiable et l'horodatage côté serveur de la transaction
- Développer la capture et le téléversement des photos justificatives et pièces d'identité rattachées à la distribution via `PiecePreuve`
- Créer l'endpoint REST transactionnel `POST /api/v1/distributions`
- Implémenter la logique métier de mise à jour atomique : enregistrement de la distribution, décrémentation du stock disponible et passage du QR code et du produit au statut `distribue`
- Développer la gestion du mode hors-ligne avec stockage local des distributions en attente et synchronisation automatique dès retour du réseau
# critère d'acceptation
- [ ] L'Agent terrain peut sélectionner le canal de distribution (Gratuit ou Subventionné) sur son smartphone
- [ ] Le formulaire exige la saisie du prix payé et la validation du règlement lors d'une distribution subventionnée
- [ ] La position GPS précise et l'horodatage exact sont automatiquement enregistrés à la validation de la distribution
- [ ] La saisie impose l'ajout d'au moins une photo ou preuve terrain attestant de la remise au bénéficiaire
- [ ] La validation réussie décrémente immédiatement la quantité en stock du dépôt ou de l'agent distributeur
- [ ] Le QR code et le produit associé basculent irréversiblement au statut « distribué »
- [ ] Une tentative de distribuer un QR code déjà marqué comme distribué est formellement rejetée par le système

---

# Titre : Module 8 - Transfert de stock (expédition, réception et traitement des anomalies)
# description
Ce module encadre les mouvements logistiques d'équipements entre entrepôts ou vers des dépôts secondaires. L'Agent terrain à l'origine déclare le début du transfert sur Mobile avec prise de photos du chargement et saisie de la quantité expédiée : le système passe les produits au statut « en cours de transfert » et incrémente le volume des unités en transit. À l'arrivée, l'Agent destinataire déclare la réception avec photos et localisation GPS, générant une quantité à déduire placée sous statut « brouillon ». Le Superadmin examine sur le Web la cohérence entre le stock reçu et le brouillon : en cas de concordance parfaite, il valide le transfert, ce qui ajuste définitivement les stocks source (-) et destination (+). En cas de disparité, une anomalie d'écart de stock est créée et analysée par le contrôle automatique : le Superadmin peut soit régulariser et ajuster les stocks, soit bloquer l'opération et figer le transfert.
# taches technique
- Modéliser et créer la table `Transfert` (id, statut, quantite_expediee, quantite_recue, quantite_brouillon_deduction, latitude_expedition, longitude_expedition, date_expedition, latitude_reception, longitude_reception, date_reception)
- Créer l'endpoint REST `POST /api/v1/transfers/ship` pour l'initialisation de l'expédition (passage en `en_cours_de_transfert`, calcul de `unites_en_transit`, capture GPS et photos)
- Créer l'endpoint REST `POST /api/v1/transfers/receive` pour la déclaration de réception (enregistrement de `quantite_brouillon_deduction`, GPS et photos)
- Développer sur l'interface Web Superadmin le tableau comparateur de vérification : stock expédié vs stock reçu déclaré en brouillon
- Implémenter l'endpoint REST de validation définitive `POST /api/v1/transfers/:id/validate` opérant la mise à jour atomique des stocks (décrémentation stock source, incrémentation stock cible, décrémentation des unités en transit)
- Développer la détection automatique d'écarts de quantité et la génération d'une `AlerteAnomalie` soumise au moteur de contrôle automatique
- Implémenter les mécanismes de traitement de l'anomalie :
  - `POST /api/v1/transfers/:id/resolve` pour l'application des ajustements après traitement et archivage de l'incident
  - `POST /api/v1/transfers/:id/block` pour le blocage immédiat du transfert et la consignation du statut bloqué
- Concevoir les formulaires mobiles dédiés à l'agent expéditeur et à l'agent réceptionnaire
# critère d'acceptation
- [ ] L'Agent terrain expéditeur peut initier un transfert avec photos du chargement et coordonnées GPS depuis l'application mobile
- [ ] Les produits expédiés passent au statut « en cours de transfert » et le compteur d'unités en transit est actualisé
- [ ] L'Agent terrain destinataire enregistre la réception avec photos et GPS, enregistrant la quantité reçue en état « brouillon »
- [ ] Le Superadmin peut visualiser le dossier de transfert sur le Web et comparer les unités expédiées avec le brouillon de réception
- [ ] Lorsque les quantités concordent, le Superadmin valide le transfert et les stocks source et destination sont ajustés automatiquement
- [ ] En cas de divergence de quantité, le système crée une anomalie d'écart de stock et exécute un contrôle automatique de risque
- [ ] Le Superadmin peut valider le traitement de l'anomalie après vérification, ce qui applique les ajustements de stock définitifs
- [ ] En cas de rejet de l'anomalie, l'action est bloquée, le transfert passe au statut « bloqué » et aucun transfert de stock définitif n'est appliqué

---
