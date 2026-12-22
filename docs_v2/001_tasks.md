# Titre : Tâche 1.1 - Modélisation de l'entité Abonnement et cycle de vie d'un mois
# description
Cette tâche initialise la structure de données et la couche de persistance pour la gestion des abonnements clients dans SYSTEME PHAOS. L'abonnement est souscrit pour une période fixe d'un mois (30 jours) à destination des comptes spécifiques (Responsable entreprise, Bailleur, Ministère). Elle met en place l'entité `Abonnement`, ses relations avec l'entité `Utilisateur`, les champs de datation et l'état d'activité.
# taches technique
- Créer l'entité TypeORM `Abonnement` avec les colonnes `id` (UUID), `utilisateur_id` (UUID, OneToOne vers Utilisateur), `statut` (enum: 'actif', 'expire', 'suspendu'), `date_debut` (timestamptz), `date_expiration` (timestamptz), `pourcentage_restant` (float calculé), `date_creation` et `date_mise_a_jour`
- Établir la relation OneToOne bidirectionnelle entre `Utilisateur` et `Abonnement`
- Définir l'énumération TypeScript `StatutAbonnement` (`ACTIF = 'actif'`, `EXPIRE = 'expire'`, `SUSPENDU = 'suspendu'`)
- Générer et appliquer la migration de base de données PostgreSQL créant la table `abonnements` avec clé étrangère et index sur `utilisateur_id` et `statut`
- Écrire le repository et les méthodes d'accès de base pour la gestion de l'abonnement
# critère d'acceptation
- [ ] La table `abonnements` est créée avec succès en base de données avec toutes ses contraintes d'intégrité
- [ ] La relation avec la table `utilisateurs` est stricte et empêche les orphelins (cascade ou suppression restreinte)
- [ ] Les index sur `utilisateur_id` et `statut` sont opérationnels pour optimiser les requêtes de contrôle d'accès
- [ ] La date d'expiration est automatiquement configurée à `date_debut + 30 jours` (ou 1 mois calendrier)

---

# Titre : Tâche 1.2 - Refonte de la vue Responsable Produit et Stock et flux d'activation QR Code (Web & Mobile)

# description
Cette tâche remplace l'ancien espace du rôle `RESPONSABLE_PRODUIT_STOCK` par une vue dédiée à l'activation physique et numérique des QR codes. Après avoir collé physiquement les QR codes papier sur chaque produit importé, le responsable utilise soit le scanner mobile, soit la page dédiée « Activation QR code » sur le Web pour soumettre un formulaire d'activation (produit, numéro de série, photo). La validation fait basculer automatiquement le statut du QR code à « Activé » et place simultanément le produit au statut « En stock ».

# taches technique

- **Backend API (NestJS)** :
  - Créer ou mettre à jour l'endpoint dédié `POST /api/v1/qr-codes/activate` (acceptant `qr_code` / `produit_id`, `numero_serie` et pièce jointe `photo`).
  - Vérifier dans une transaction atomique : l'existence du produit importé, la correspondance et l'unicité du `numero_serie`, et l'état non déjà activé/bloqué du QR code.
  - À la validation, mettre à jour simultanément : `qr_code.statut = 'ACTIVE'` et `produit.statut = 'EN_STOCK'`, enregistrer la preuve photo, l'horodatage et l'identifiant du responsable, puis déclencher la synchronisation de mise en stock vers Dolibarr si applicable.

- **Frontend Web (Vue Responsable Produit et Stock)** :
  - Remplacer le tableau de bord du responsable produit/stock par la page dédiée « Activation QR code ».
  - Implémenter le formulaire d'activation comprenant : sélecteur/scan du Produit (ou code QR), champ Numéro de série, et upload/capture de Photo du produit étiqueté.
  - Afficher la liste des activations récentes avec le statut actualisé (`QR Activé` / `En stock`) et la photo justificative.

- **Application Mobile (Parcours Responsable Produit et Stock)** :
  - Adapter l'écran d'accueil du profil responsable produit/stock pour ouvrir directement le scanner de QR code ou le canal « Activation QR code ».
  - Permettre le scan du QR code papier collé sur le produit, le pré-remplissage du produit, la saisie/scan du numéro de série, la prise de photo via la caméra et la soumission vers `POST /api/v1/qr-codes/activate`.

# fichiers concernés

- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/qr-codes/qr-codes.controller.ts` — ajout de la route `POST /api/v1/qr-codes/activate` avec support multipart/photo.
  - `apps/api/src/modules/qr-codes/qr-codes.service.ts` — transaction atomique de passage du QR code à `ACTIVE` et du produit à `EN_STOCK`.
  - `apps/api/src/modules/qr-codes/dto/activate-qr-code.dto.ts` — validation des champs `produit_id` / `qr_code`, `numero_serie` et `photo`.
  - `apps/api/src/modules/products/products.service.ts` — mise à jour du statut produit (`EN_STOCK`) et éligibilité distribution.
  - `apps/api/src/modules/dolibarr/` — synchronisation du mouvement d'entrée en stock lors de l'activation QR.

- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/qr-codes/ActivationQrCodePage.tsx` — page dédiée « Activation QR code » avec formulaire et historique.
  - `apps/web/src/components/layout/Sidebar.tsx` & `apps/web/src/routes/` — redirection du rôle `RESPONSABLE_PRODUIT_STOCK` vers la page « Activation QR code ».
  - `apps/web/src/services/qr-codes.api.ts` — appel API multipart vers `POST /api/v1/qr-codes/activate`.

- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/ActivationQrCodeScreen.tsx` — écran de scan QR, numéro de série et capture photo caméra.
  - `apps/mobile/src/navigation/` — routage d'accueil dédié au rôle `RESPONSABLE_PRODUIT_STOCK`.
  - `apps/mobile/src/services/qr-codes.api.ts` — envoi du formulaire d'activation et de la photo vers l'API.

# critère d'acceptation
- [ ] Le responsable produit et stock accède directement au canal « Activation QR code » sur Web et au scan d'activation sur Mobile.
- [ ] Le formulaire exige obligatoirement le produit (ou QR), le numéro de série et une photo avant soumission.
- [ ] La validation fait passer automatiquement et atomiquement le statut du QR code à « ACTIVE » et celui du produit à « EN_STOCK ».
- [ ] Un produit activé devient immédiatement éligible dans la liste des produits disponibles pour la distribution.

---

# Titre : Tâche 1.3 - Moteur de calcul du pourcentage d'abonnement restant et endpoints d'administration
# description
Cette tâche développe le moteur algorithmique calculant dynamiquement le pourcentage d'abonnement restant sur la période d'un mois. Ce pourcentage est calculé selon la formule `max(0, min(100, ((date_expiration - now()) / (date_expiration - date_debut)) * 100))`. Le service met également à disposition les endpoints REST nécessaires à la consultation administrative et à la réactivation d'un compte expiré.
# taches technique
- Implémenter la méthode utilitaire `calculerPourcentageRestant(dateDebut: Date, dateExpiration: Date): number` dans `AbonnementsService`
- Créer un cron job ou une tâche planifiée NestJS (`@Cron`) vérifiant périodiquement les abonnements arrivés à expiration et basculant leur statut à `expire`
- Développer le contrôleur REST `AbonnementsController` préfixé par `/api/v1/abonnements` protégé par `JwtAuthGuard` et `RolesGuard` réservé au Superadmin
- Exposer l'endpoint `GET /api/v1/abonnements` listant tous les abonnements clients avec leur statut, utilisateur rattaché, dates et pourcentage restant calculé en temps réel
- Exposer l'endpoint `POST /api/v1/abonnements/:id/reactiver` réactivant un abonnement expiré pour une nouvelle période d'un mois à compter du clic
# critère d'acceptation
- [ ] Le calcul du pourcentage restant est exact (100% le premier jour, décroissance linéaire jusqu'à 0% au bout d'un mois)
- [ ] L'endpoint de listing retourne l'ensemble des informations d'abonnement enrichies des métadonnées du client
- [ ] L'action de réactivation remet le statut à `actif`, met à jour la `date_debut` à l'instant présent et recalcule l'expiration à J+30
- [ ] L'accès aux endpoints d'administration des abonnements est strictement restreint au rôle `SUPERADMIN`

---

# Titre : Tâche 1.4 - Guard de contrôle d'accès abonnement et verrouillage de l'interface client
# description
Cette tâche implémente le Guard d'autorisation NestJS chargé de vérifier la validité de l'abonnement d'un client lors de ses requêtes API, ainsi que la restitution d'un code d'erreur dédié permettant aux applications Web et Mobile de bloquer l'interface utilisateur dès que l'abonnement est expiré ou inactif.
# taches technique
- Développer le Guard NestJS `SubscriptionActiveGuard` vérifiant le statut de l'abonnement pour l'utilisateur extrait du token JWT
- Configurer les exceptions de refus : renvoyer une erreur HTTP `403 Forbidden` avec le code métier `SUBSCRIPTION_EXPIRED` et un message explicite
- Appliquer le Guard sur l'ensemble des routes protégées dédiées aux clients : consultation des dashboards Bailleur/Ministère, cartographie des points de vente et scan de numéro de série Responsable entreprise
- Gérer l'intercepteur HTTP côté Frontend Web (React Axios/Fetch interceptor) pour intercepter `SUBSCRIPTION_EXPIRED` et afficher un écran bloquant
- Gérer l'intercepteur HTTP côté Mobile (React Native / Expo) pour bloquer l'accès aux fonctionnalités de scan et de recherche en cas d'abonnement inactif
# critère d'acceptation
- [ ] Tant que l'abonnement est actif, le client accède normalement à l'ensemble de ses fonctionnalités autorisées
- [ ] Dès que l'abonnement expire ou passe en statut inactif, toute requête vers les routes métier protégées est rejetée avec HTTP 403 et code `SUBSCRIPTION_EXPIRED`
- [ ] L'interface Web cliente affiche immédiatement un écran de verrouillage informant le client de l'expiration de son compte
- [ ] L'application Mobile du Responsable entreprise affiche une bannière de blocage interdisant la recherche ou le scan de produits

---

# Titre : Tâche 1.5 - Interface Web Superadmin : Section ABONNEMENT et réactivation en un clic
# description
Cette tâche conçoit l'interface graphique dédiée à la gestion des abonnements au sein du tableau de bord Superadmin. Elle intègre un tableau récapitulatif présentant les clients abonnés, leur rôle, leur organisation/Tiers, leur statut d'abonnement, une barre de progression visuelle du pourcentage restant sur le mois en cours, et le bouton d'action `Activer` pour réactiver immédiatement un abonnement expiré.
# taches technique
- Créer la page Web `SubscriptionsAdminPage.tsx` sous la route `/admin/abonnements` accessible dans le menu latéral du Superadmin
- Développer le service API client `subscriptions.service.ts` consommant `GET /api/v1/abonnements` et `POST /api/v1/abonnements/:id/reactiver`
- Concevoir le composant de jauge / barre de progression affichant le pourcentage restant (vert > 50%, orange 20-50%, rouge < 20%)
- Intégrer le bouton d'action `Activer` sur les lignes dont le statut est `expire` ou inactif, avec modale de confirmation et état de chargement
- Notifier visuellement le Superadmin du succès de la réactivation via un toast et rafraîchir dynamiquement la liste
# critère d'acceptation
- [ ] La section ABONNEMENT n'est visible et accessible que par le Superadmin
- [ ] Le tableau affiche clairement le nom du client, son rôle, son organisation Dolibarr, la date d'échéance et le pourcentage restant
- [ ] Le clic sur `Activer` appelle l'API de réactivation et bascule immédiatement le statut à `Actif` avec réinitialisation à 100%
- [ ] L'état de blocage du client associé est instantanément levé après réactivation

---

# Titre : Tâche 1.6 - Interfaces dédiées des clients abonnés : Dashboards et fonctionnalités autorisées
# description
Cette tâche implémente les vues opérationnelles réservées aux clients disposant d'un abonnement actif : tableau de bord de suivi macro pour le Bailleur et le Ministère sur le portail Web, et double interface Web/Mobile pour le Responsable entreprise (cartographie des points de vente sur le portail Web, scan QR et recherche par numéro de série sur l'application Mobile).
# taches technique
- Développer la page `DonorMinistryDashboardPage.tsx` affichant les indicateurs agrégés de traçabilité, volume d'équipements déployés et taux de couverture
- Développer le composant de cartographie des points de vente `PointsDeVenteMap.tsx` affichant la répartition géographique des revendeurs et stocks pour le Responsable entreprise
- Intégrer sur l'application Mobile du Responsable entreprise l'accès sécurisé à l'outil de scan QR et de recherche directe par numéro de série
- Mettre en place les bannières d'information affichant l'état actif de l'abonnement sur l'en-tête client
# critère d'acceptation
- [ ] Le Bailleur et le Ministère accèdent à leur dashboard analytique sans pouvoir modifier les données opérationnelles
- [ ] Le Responsable entreprise visualise la cartographie interactive de ses points de vente et stocks associés
- [ ] Le scan et la recherche de numéro de série sur mobile fonctionnent de manière fluide pour le Responsable entreprise tant que son abonnement est actif
- [ ] Toutes ces interfaces basculent en vue verrouillée dès notification de l'expiration de l'abonnement

---

# Titre : Tâche 2.1 - Modélisation des entités Commande et Expédition avec intégration Dolibarr
# description
Cette tâche pose les fondations du schéma de données pour le module de gestion des commandes et des expéditions de matériel, en articulation étroite avec le système Dolibarr. Elle définit l'entité `Commande` (référence Dolibarr, statut de commande, bon de commande associé) et l'entité `Expedition` (étapes de transport, suivi des preuves photographiques, coordonnées GPS et déduction de stock en brouillon).
# taches technique
- Créer l'entité `Commande` avec `id` (UUID), `reference_dolibarr` (string), `bon_commande_ref` (string), `statut_commande` (enum: 'validee' [1], 'en_cours_expedition' [2], 'delivree' [3]), `client_tiers_id` (string), `date_commande` (timestamptz)
- Créer l'entité `Expedition` avec `id` (UUID), `commande_id` (UUID, ManyToOne vers Commande), `etape` (enum: 'debut_expedition', 'livraison'), `statut` (enum: 'en_cours', 'livre', 'bloque'), `quantite_livree` (int), `quantite_brouillon_deduction` (int), `photos_chargement` (jsonb), `photos_livraison` (jsonb), coordonnées GPS de départ et d'arrivée, dates associées
- Définir la table de jointure `commande_produits` associant les produits et QR codes réservés à la commande
- Étendre l'énumération des statuts produits et QR codes pour intégrer le statut `RESERVE = 'reserve'`
- Créer et exécuter la migration PostgreSQL correspondante avec clés étrangères et index
# critère d'acceptation
- [ ] Les tables `commandes`, `expeditions` et `commande_produits` sont créées avec succès
- [ ] Le statut de commande prend en charge les codes normalisés : 1 = Validée, 2 = Expédition en cours, 3 = Délivrée
- [ ] L'entité Produit et l'entité CodeQR acceptent le statut `reserve`
- [ ] Les champs de géolocalisation et de stockage des preuves photographiques sont configurés pour les étapes d'expédition et de livraison

---

# Titre : Tâche 2.2 - Connecteur Dolibarr API : Enregistrement de commande validée et réservation des stocks
# description
Cette tâche développe le connecteur d'intégration avec l'API REST de Dolibarr pour la prise en charge d'une commande validée (statut 1). Le connecteur lit le formulaire de commande validée depuis Dolibarr, enregistre la commande dans SYSTEME PHAOS, récupère le bon de commande généré et bascule automatiquement les produits et QR codes associés au statut `réservé`.
# taches technique
- Développer la méthode `enregistrerCommandeValidee(payload)` dans `DolibarrApiClient` appelant les endpoints commandes de Dolibarr
- Implémenter le service `CommandesService` orchestrant la réception des données de commande validée depuis Dolibarr
- Mettre à jour le statut des produits sélectionnés et de leurs QR codes associés à `reserve` dans la base SYSTEME PHAOS
- Récupérer et stocker la référence du bon de commande officiel généré par Dolibarr
- Écrire des tests unitaires mockant les retours d'API Dolibarr pour le statut commande 1 et la réservation
# critère d'acceptation
- [ ] L'appel à l'API Dolibarr enregistre la commande avec le statut validé (`1 = Validée`)
- [ ] Le bon de commande officiel généré par Dolibarr est lié à la commande dans SYSTEME PHAOS
- [ ] Tous les produits et QR codes inclus dans la commande basculent immédiatement au statut `reserve`
- [ ] Un produit au statut `reserve` ne peut être sélectionné pour une autre commande ou un autre mouvement

---

# Titre : Tâche 2.3 - Interface Web Superadmin : Formulaire et canal Commande
# description
Cette tâche conçoit l'écran Web de gestion des commandes pour le Superadmin. Elle met à disposition le canal `commande`, permettant de sélectionner une commande déjà validée dans Dolibarr, d'en afficher les détails contractuels (référence, client/tiers, produits commandés, quantités) et de confirmer la prise en charge logistique dans SYSTEME PHAOS.
# taches technique
- Créer la page Web `OrdersManagementPage.tsx` sous la route `/admin/commandes`
- Développer le composant de sélection du canal `commande` et de recherche de commandes Dolibarr validées
- Afficher le récapitulatif complet de la commande : tiers destinataire, bon de commande, liste des numéros de série et QR codes réservés
- Intégrer les boutons d'export et d'impression du bon de commande Dolibarr
- Raccorder les actions à l'API `POST /api/v1/commandes/synchroniser` avec gestion des erreurs réseau
# critère d'acceptation
- [ ] Le Superadmin accède à la liste des commandes validées issues de Dolibarr
- [ ] La sélection d'une commande affiche la liste exacte des produits associés et leur état `réservé`
- [ ] Le bon de commande Dolibarr est visualisable et téléchargeable depuis l'interface
- [ ] L'ergonomie est alignée sur la charte graphique de SYSTEME PHAOS

---

# Titre : Tâche 2.4 - Application Mobile : Début d'expédition par l'Agent terrain PHAOS
# description
Cette tâche développe le flux mobile du début d'expédition de commande, opéré par l'Agent terrain sous son profil d'intervention `PHAOS`. L'agent sélectionne la commande, capture les photographies obligatoires du chargement (upload ou caméra), tandis que l'application extrait automatiquement la géolocalisation GPS certifiée de l'appareil avant validation.
# taches technique
- Développer l'écran mobile `CommandeExpeditionDepartScreen.tsx` sur l'application Expo / React Native
- Restreindre l'accès à ce flux à l'Agent terrain sous son profil d'intervention `PHAOS`
- Intégrer le composant de capture photo multi-vues (chargement du camion, bon d'enlèvement) avec compression côté client
- Récupérer les coordonnées GPS certifiées via `expo-location` sans possibilité de modification manuelle
- Développer l'endpoint backend `POST /api/v1/expeditions/depart` avec `FilesInterceptor` validant les clichés et coordonnées
# critère d'acceptation
- [ ] Seul l'Agent terrain sous le profil PHAOS peut initier le début d'expédition de la commande
- [ ] La prise d'au moins une photo du chargement est obligatoire pour débloquer la validation
- [ ] La position GPS (latitude, longitude, précision) et l'horodatage serveur sont automatiquement collectés et certifiés
- [ ] SYSTEME PHAOS valide automatiquement la soumission et prépare l'appel à l'API Dolibarr

---

# Titre : Tâche 2.5 - Synchronisation Dolibarr : Commande en cours d'expédition et unités en transit
# description
Cette tâche implémente l'orchestration backend reliant la validation mobile du départ d'expédition à l'API Dolibarr. Dès validation par SYSTEME PHAOS, l'API Dolibarr est notifiée pour basculer le statut de la commande à `en cours d'expédition` (code statut `2`), déclenchant la mise à jour des stocks et l'affichage en temps réel du nombre d'unités en transit dans les tableaux de bord PHAOS.
# taches technique
- Développer la méthode `passerCommandeEnExpedition(commandeId, dolibarrRef)` dans le service d'intégration Dolibarr
- Envoyer la requête de mise à jour de statut à Dolibarr pour affecter le code statut `2` (`Expédition en cours`)
- Déclencher le changement de statut de stock dans Dolibarr pour basculer les produits en transit
- Mettre à jour l'entité `Expedition` dans SYSTEME PHAOS avec l'état `en_cours` et consigner les coordonnées GPS de départ
- Calculer et exposer la métrique `nombre d'unités en transit` sur les API de consultation de stock de SYSTEME PHAOS
# critère d'acceptation
- [ ] L'appel vers Dolibarr API met à jour le statut de la commande à `2 = Expédition en cours`
- [ ] Le stock Dolibarr bascule les unités concernées sous le statut transit
- [ ] SYSTEME PHAOS affiche le compteur mis à jour du nombre d'unités en transit sur la commande et l'entrepôt source
- [ ] En cas de rupture réseau avec Dolibarr, une file d'attente de synchronisation garantit la cohérence finale

---

# Titre : Tâche 2.6 - Application Mobile : Déclaration de livraison par l'Agent terrain PHAOS
# description
Cette tâche développe le flux mobile de livraison de la commande sur le site récepteur, exécuté par l'Agent terrain avec le profil `PHAOS`. L'agent prend les photos justificatives de la livraison/déchargement et valide la réception, déclenchant la capture GPS automatique et la soumission du dossier vers SYSTEME PHAOS.
# taches technique
- Développer l'écran mobile `CommandeLivraisonScreen.tsx` dédié à la remise des équipements
- Intégrer la capture obligatoire des photos de déchargement et du récépissé de remise
- Récupérer automatiquement les coordonnées GPS réelles et l'horodatage de la livraison
- Développer l'endpoint backend `POST /api/v1/expeditions/livraison` avec téléversement multipart
- Valider automatiquement la conformité technique de la soumission dans SYSTEME PHAOS
# critère d'acceptation
- [ ] L'Agent terrain PHAOS peut sélectionner la commande en transit et déclarer sa livraison
- [ ] Les photos de déchargement sont téléversées et stockées de manière sécurisée
- [ ] La géolocalisation GPS d'arrivée est automatiquement enregistrée et liée à la livraison
- [ ] SYSTEME PHAOS accuse réception de la soumission et déclenche la notification à destination de Dolibarr

---

# Titre : Tâche 2.7 - Synchronisation Dolibarr : Commande délivrée, Bon de livraison et stock brouillon
# description
Cette tâche orchestre les conséquences de la livraison mobile au niveau de l'API Dolibarr et du cœur métier PHAOS. Dolibarr passe la commande au statut `délivrée` (code statut `3`) et produit le Bon de livraison (BL) officiel. Simultanément, SYSTEME PHAOS met en état de **brouillon** la quantité à déduire du stock, sans appliquer de mouvement de stock définitif à ce stade.
# taches technique
- Développer l'appel Dolibarr API pour passer la commande au statut `3 = Délivrée`
- Récupérer le Bon de livraison (BL) généré par Dolibarr et stocker sa référence dans `Expedition`
- Enregistrer dans SYSTEME PHAOS le champ `quantite_brouillon_deduction` correspondant à la quantité constatée
- Garantir qu'aucun décrément définitif du stock physique n'est appliqué tant que le Superadmin n'a pas validé
- Émettre un événement interne `expedition.livraison.brouillon_cree` pour notifier le portail Web Superadmin
# critère d'acceptation
- [ ] La commande Dolibarr passe au statut `3 = Délivrée`
- [ ] Le Bon de livraison (BL) officiel émis par Dolibarr est rattaché au dossier
- [ ] SYSTEME PHAOS consigne la quantité à déduire en statut strict de **brouillon**
- [ ] Les stocks disponibles des entrepôts demeurent inchangés jusqu'à la revue Superadmin

---

# Titre : Tâche 2.8 - Interface Web Superadmin : Rapprochement BL vs Brouillon et validation nominale
# description
Cette tâche développe l'interface Web Superadmin de vérification manuelle de la livraison. Le Superadmin compare la quantité livrée figurant sur le Bon de livraison Dolibarr avec la quantité mise en brouillon par SYSTEME PHAOS. En cas de cohérence stricte (0 anomalie), le Superadmin clique sur `Valider`, ce qui ordonne à Dolibarr la diminution automatique définitive du stock.
# taches technique
- Développer la page de rapprochement de livraison `OrdersReconciliationPage.tsx`
- Concevoir le tableau comparatif affichant côte à côte : Quantité commandée, Quantité Bon de livraison (BL) Dolibarr, Quantité brouillon PHAOS, photos et coordonnées GPS
- Développer l'endpoint sécurisé `POST /api/v1/expeditions/:id/valider` réservé au Superadmin
- Dans une transaction atomique, clôturer l'expédition en statut `livre`, solder le brouillon et déclencher l'appel API Dolibarr pour décrémenter définitivement le stock
- Mettre à jour le statut des produits et QR codes à `en_stock` (entrepôt destinataire) ou `distribuable`
# critère d'acceptation
- [ ] Le Superadmin visualise en vis-à-vis le Bon de livraison Dolibarr et le brouillon système
- [ ] Lorsque les quantités sont strictement égales, le bouton `Valider` est actif
- [ ] Le clic sur `Valider` confirme 0 anomalie et déclenche la diminution automatique du stock dans Dolibarr
- [ ] L'expédition passe à l'état définitif `livre` et le transit est soldé à zéro

---

# Titre : Tâche 2.9 - Détection des écarts de livraison, contrôle automatique et historisation Alerte
# description
Cette tâche implémente le moteur de gestion des non-conformités de livraison lorsqu'une divergence est constatée entre le Bon de livraison et le brouillon système. Le Superadmin déclare l'anomalie (`écart de stock`), ce qui active le contrôle automatique par SYSTEME PHAOS, attribue un score de risque et historise l'incident dans la section **Alerte** du système.
# taches technique
- Développer le DTO `CreateOrderDiscrepancyDto` (`motif`, `quantite_constatee`, `commentaire`)
- Créer l'endpoint `POST /api/v1/expeditions/:id/anomalie` réservé au Superadmin
- Déclencher le moteur de contrôle automatique SYSTEME PHAOS calculant l'écart (manquant vs excédentaire) et le niveau de sévérité
- Créer et persister l'entité `AlerteAnomalie` de type `ECART_LIVRAISON_COMMANDE` (gravité grave, couleur rouge, détails des unités)
- Historiser l'alerte dans le registre officiel des alertes et notifier immédiatement le tableau de bord Superadmin
# critère d'acceptation
- [ ] Si une incohérence est constatée, le Superadmin peut créer une anomalie d'écart de stock en un clic avec motif obligatoire
- [ ] SYSTEME PHAOS exécute automatiquement le contrôle algorithmique de risque
- [ ] Une entrée d'alerte critique est créée et consultable dans la section Alerte avec toutes les pièces justificatives
- [ ] Aucun mouvement de stock automatique n'est appliqué tant que le litige n'est pas instruit

---

# Titre : Tâche 2.10 - Procédures d'arbitrage Superadmin : Traitement régularisé ou blocage de l'expédition
# description
Cette tâche implémente les deux issues d'arbitrage de l'anomalie de livraison offertes au Superadmin. Si l'anomalie est justifiée et validée, le Superadmin clique sur `Traiter`, ce qui ordonne la diminution du stock par Dolibarr selon l'arbitrage et clôture l'alerte. Si l'opération est rejetée, l'action est définitivement bloquée et SYSTEME PHAOS passe le statut de l'expédition à `bloqué`.
# taches technique
- Développer l'endpoint `POST /api/v1/expeditions/:id/traiter` (régularisation avec PV d'arbitrage)
- Sur action `Traiter` : appliquer la diminution du stock appropriée via l'API Dolibarr, passer l'expédition à `valide`, solder le brouillon et marquer l'alerte comme traitée (`resolue`)
- Développer l'endpoint `POST /api/v1/expeditions/:id/bloquer` (blocage irrévocable avec justification)
- Sur action `Bloquer` : basculer l'expédition au statut `bloque`, verrouiller les unités et produits concernés en litige et maintenir l'alerte active dans le registre des contentieux
- Développer le composant Web interactif d'arbitrage avec boutons distincts `Traiter` et `Bloquer l'expédition`
# critère d'acceptation
- [ ] En cas de traitement accepté (`Traiter`), la diminution de stock est transmise à Dolibarr et l'anomalie est marquée traitée
- [ ] En cas de rejet, le clic sur bloquer passe immédiatement le statut de l'expédition à `bloque`
- [ ] Tout produit rattaché à une expédition bloquée est verrouillé contre toute distribution ou remise en circulation
- [ ] L'alerte demeure ouverte et active au registre des contentieux logistiques en cas de blocage

---

# Titre : Tâche 3.1 - Modélisation de l'entité Vente et structure de transaction financière
# description
Cette tâche conçoit le modèle de données de la vente terrain opérée par les revendeurs. Elle crée l'entité `Vente` regroupant les informations relatives au client, aux produits vendus (avec référence numéro de série), aux tarifs (prix unitaire, montant total calculé), au terminal, à la date, au moyen de paiement et au statut du paiement (automatisé à `payé`).
# taches technique
- Créer l'entité TypeORM `Vente` avec colonnes `id` (UUID), `agent_id` (UUID), `nom_client` (string), `telephone_client` (string), `prix_vente` (decimal), `montant_total` (decimal), `date_vente` (timestamptz), `terminal_id` (string), `moyen_paiement` (enum: 'especes', 'mobile_money', 'cheque', 'virement'), `statut_paiement` (enum: 'paye', 'en_attente', 'annule'), coordonnées GPS (`latitude`, `longitude`)
- Créer la table de relation `vente_produits` liant les produits et numéros de série vendus
- Établir la liaison avec l'entité `PiecePreuve` pour rattacher les photos et justificatifs de vente
- Générer et exécuter la migration de base de données PostgreSQL
- Écrire le DTO de validation `CreateSaleDto` avec vérification stricte de tous les champs obligatoires
# critère d'acceptation
- [ ] La table `ventes` est créée en base de données avec toutes ses clés étrangères et contraintes
- [ ] Le champ `statut_paiement` possède une valeur par défaut cohérente
- [ ] La relation avec les pièces de preuve et les produits vendus garantit l'intégrité référentielle
- [ ] Les champs financiers utilisent le type `decimal` pour interdire les erreurs d'arrondi

---

# Titre : Tâche 3.2 - Application Mobile : Formulaire de vente terrain pour Agent Revendeur
# description
Cette tâche développe l'écran mobile de vente terrain sur l'application mobile, exclusivement accessible à l'Agent terrain sous son profil d'intervention `Revendeur`. Le formulaire permet la saisie du client, la sélection ou le scan des produits / numéros de série, le prix unitaire, le calcul automatique en temps réel du montant total, la sélection du moyen de paiement, la prise de photo justificative et le clic sur `Valider`.
# taches technique
- Créer l'écran `VenteTerrainScreen.tsx` sur l'application mobile React Native / Expo
- Restreindre l'accès à cet écran au profil d'intervention `Revendeur` de l'Agent terrain
- Intégrer le scanner de code-barres / QR code pour associer rapidement les numéros de série des produits en stock
- Implémenter le moteur de calcul réactif calcu lant automatiquement le montant total selon les quantités et le prix de vente unitaire
- Intégrer la capture photo (caméra ou galerie) du reçu / bon de vente et du matériel remis
- Assurer le renseignement automatique des métadonnées du terminal et de l'horodatage
# critère d'acceptation
- [ ] Le formulaire de vente est accessible uniquement aux agents intervenant sous le profil Revendeur
- [ ] Le montant total de paiement se calcule automatiquement et sans délai dès la saisie du prix ou des produits
- [ ] La prise d'au moins une photo ou preuve de transaction est requise avant validation
- [ ] L'interface utilisateur est fluide et prévient les erreurs de double soumission

---

# Titre : Tâche 3.3 - Moteur transactionnel de vente SYSTEME PHAOS : GPS, horodatage et statuts
# description
Cette tâche implémente le contrôleur et le service backend de traitement de la vente dans SYSTEME PHAOS. Lors de la soumission mobile, le système extrait et certifie la position GPS, horodate l'opération, enregistre la transaction dans l'historique de la section **Vente**, bascule automatiquement le statut de paiement à `payé` et fait évoluer le statut du produit et de son QR code vers `vendu`.
# taches technique
- Développer le contrôleur REST `POST /api/v1/ventes` acceptant le payload multipart (données de vente + preuves photographiques)
- Dans `VentesService`, orchestrer la transaction atomique TypeORM :
  - Enregistrer la localisation GPS certifiée et l'horodatage serveur
  - Basculer automatiquement `statut_paiement` à `paye`
  - Basculer `statut_stock` du produit à `vendu` et `statut` du CodeQR à `vendu`
  - Rattacher les pièces de preuve à la vente
- Historiser l'opération dans la section d'audit **Vente**
- Émettre l'événement interne `vente.validee` pour déclencher la synchronisation Dolibarr et la garantie
# critère d'acceptation
- [ ] Dès le clic sur Valider, le statut de paiement est automatiquement enregistré comme `payé`
- [ ] Les coordonnées GPS certifiées et la date exacte sont attachées à la vente dans l'historique
- [ ] Le produit et son QR code passent immédiatement au statut officiel `vendu`
- [ ] L'événement déclencheur de synchronisation Dolibarr et d'activation de garantie est émis avec succès

---

# Titre : Tâche 3.4 - Connecteur Dolibarr API : Diminution de stock, facturation et fiche produit
# description
Cette tâche réalise l'interfaçage automatique entre la vente validée dans SYSTEME PHAOS et l'API REST de Dolibarr. Dès validation du paiement, le connecteur commande la diminution automatique du stock dans Dolibarr, crée la facture client avec statut `payée` et synchronise l'historique de la vente directement dans la fiche produit correspondante dans Dolibarr.
# taches technique
- Développer la méthode `synchroniserVenteDolibarr(venteId)` dans le service d'intégration Dolibarr
- Commander la décrémentation automatique du stock de l'entrepôt/point de vente dans Dolibarr via `POST /stockmovements`
- Créer la facture client dans Dolibarr (`POST /invoices`), y rattacher les lignes de produits vendus et la marquer au statut `payée` (`POST /invoices/:id/payments`)
- Mettre à jour la fiche produit Dolibarr (`PUT /products/:id`) pour y consigner l'état `vendu`, la date de cession et les références de facturation
- Implémenter un système de réessai automatique avec journalisation en cas d'indisponibilité momentanée de l'API Dolibarr
# critère d'acceptation
- [ ] Le stock du produit dans Dolibarr est automatiquement diminué dès la validation de la vente
- [ ] La facture client associée est générée dans Dolibarr avec le statut `payée`
- [ ] La fiche produit Dolibarr intègre et affiche l'historique complet de la vente
- [ ] Aucune incohérence de stock ne subsiste entre SYSTEME PHAOS et Dolibarr

---

# Titre : Tâche 3.5 - Interface Web : Consultation et audit de l'historique de la section Vente
# description
Cette tâche conçoit l'interface Web permettant au Superadmin et au Responsable d'entreprise de consulter, filtrer et auditer l'ensemble des ventes terrain réalisées. L'écran présente les transactions enregistrées, les informations clients, les numéros de série vendus, les factures Dolibarr associées, la géolocalisation de la vente et l'accès aux preuves photographiques.
# taches technique
- Créer la page Web `SalesHistoryPage.tsx` sous la route `/admin/ventes`
- Développer les filtres avancés de recherche : par période, par revendeur/agent, par référence de produit, par statut de paiement
- Développer la vue détaillée d'une vente affichant les preuves photo, le lien direct vers la facture Dolibarr et la position GPS sur carte interactive
- Exposer les fonctions d'exportation de l'historique des ventes au format Excel et CSV
# critère d'acceptation
- [ ] Le Superadmin et le Responsable d'entreprise accèdent à l'historique complet de la section Vente
- [ ] Chaque ligne de vente détaille le montant encaissé, l'agent revendeur, le produit et la date certifiée
- [ ] Les preuves photographiques et les coordonnées GPS de la transaction sont visualisables en un clic
- [ ] L'export de données est fidèle aux enregistrements de la base

---

# Titre : Tâche 4.1 - Modélisation de l'entité Retour SAV et traçabilité des origines
# description
Cette tâche met en place le modèle de données du flux SAV de Retour de produit. Le retour peut survenir depuis trois origines opérationnelles distinctes : lors d'un transfert, lors d'une vente ou lors d'une distribution. L'entité enregistre l'équipement concerné, l'origine du mouvement, le motif du retour, les pièces de preuve et l'impact sur le stock.
# taches technique
- Créer l'entité TypeORM `Retour` avec colonnes `id` (UUID), `produit_id` (UUID, ManyToOne vers Produit), `agent_id` (UUID), `origine_mouvement` (enum: 'transfert', 'vente', 'distribution'), `motif` (text), `latitude` (float), `longitude` (float), `date_retour` (timestamptz), `entrepot_id` (UUID)
- Définir la relation avec `PiecePreuve` pour associer les photographies constatant l'état du produit retourné
- Créer la migration de base de données PostgreSQL correspondante avec index sur `produit_id` et `origine_mouvement`
- Écrire le DTO de validation `CreateReturnDto` avec validation obligatoire du motif et de l'origine
# critère d'acceptation
- [ ] La table `retours` est créée avec succès en base de données
- [ ] Le champ `origine_mouvement` accepte strictement les trois valeurs : transfert, vente, distribution
- [ ] Le lien avec le produit, l'entrepôt de réintégration et les photos de preuve est assuré
- [ ] Les contraintes d'intégrité interdisent la saisie d'un retour sans motif ou sans produit identifié

---

# Titre : Tâche 4.2 - Application Mobile : Canal Retour SAV multi-profil (PHAOS, Distributeur, Revendeur)
# description
Cette tâche développe le flux mobile du canal `Retour` SAV. Ce canal est accessible aux Agents terrain sous leurs différents profils opérationnels habilités : `PHAOS`, `Distributeur` et `Revendeur`. L'agent sélectionne le produit (par scan QR ou saisie du numéro de série), choisit l'origine du mouvement, renseigne le motif, téléverse les photos et valide avec capture GPS automatique.
# taches technique
- Développer l'écran mobile `RetourProduitScreen.tsx` sur l'application React Native
- Configurer l'accès au canal Retour pour les profils Agent terrain : PHAOS, Distributeur et Revendeur
- Intégrer la sélection du produit via lecteur de QR code ou recherche par numéro de série
- Proposer la sélection obligatoire de l'origine (`Transfert`, `Vente`, `Distribution`) et le champ texte du motif
- Intégrer la capture photo obligatoire (caméra ou galerie) attestant de l'état physique du matériel
- Collecter automatiquement les coordonnées GPS certifiées au moment du clic sur `Valider`
# critère d'acceptation
- [ ] L'Agent terrain peut utiliser le canal Retour quel que soit son profil actif (PHAOS, Distributeur ou Revendeur)
- [ ] Le numéro de série du produit retourné est obligatoirement vérifié contre la base
- [ ] L'origine du mouvement et les photos justificatives sont obligatoires avant validation
- [ ] La position GPS est automatiquement enregistrée sans saisie manuelle

---

# Titre : Tâche 4.3 - Moteur de recalcul de stock et remise en service SYSTEME PHAOS : Section Retour
# description
Cette tâche implémente le moteur backend de traitement du retour produit. Dès validation du formulaire mobile, le système enregistre les coordonnées GPS, horodate l'action, l'historise dans la section **Retour**, recalcule le stock de l'entrepôt d'accueil par une **entrée en stock** (+1) et bascule le statut du QR code et du produit à `En stock`.
# taches technique
- Développer le contrôleur REST `POST /api/v1/sav/retours` acceptant le payload multipart
- Dans `RetoursService`, exécuter la transaction atomique TypeORM :
  - Enregistrer la fiche de retour avec GPS et horodatage certifié
  - Recalculer le stock de l'entrepôt de destination en appliquant une entrée en stock (`stock_disponible += 1`)
  - Basculer `statut_stock` du produit à `en_stock` et `statut` du CodeQR à `active` / `en_stock`
  - Enlever tout verrouillage éventuel lié à un litige antérieur
- Historiser l'opération dans la section d'audit **Retour**
- Émettre l'événement interne `sav.retour.effectue` pour actualiser les métriques de stock en temps réel
# critère d'acceptation
- [ ] Le produit et son QR code réintègrent immédiatement le statut officiel `En stock`
- [ ] Le stock disponible de l'entrepôt récepteur est automatiquement incrémenté de l'unité retournée
- [ ] L'historique complet du retour (date, agent, motif, GPS, photos) est consigné dans la section Retour
- [ ] Le produit redevient immédiatement disponible pour de nouveaux mouvements logistiques

---

# Titre : Tâche 5.1 - Modélisation de l'entité Rebut SAV et déclassement de matériel
# description
Cette tâche conçoit le schéma de données pour le traitement des rebuts de produits défaillants ou irréparables. Le rebut peut être constaté lors d'un transfert, d'une vente ou d'une distribution. L'entité enregistre l'équipement, l'origine, le motif technique d'irréparabilité, les preuves photographiques, et prépare la sortie définitive du stock avec blocage de sécurité.
# taches technique
- Créer l'entité TypeORM `Rebut` avec `id` (UUID), `produit_id` (UUID, ManyToOne vers Produit), `agent_id` (UUID), `origine_mouvement` (enum: 'transfert', 'vente', 'distribution'), `motif` (text), `latitude` (float), `longitude` (float), `date_rebut` (timestamptz), `entrepot_id` (UUID)
- Établir la liaison avec `PiecePreuve` pour conserver les photographies documentant le dommage irrémédiable
- Générer et exécuter la migration de base de données PostgreSQL créant la table `rebuts`
- Créer le DTO `CreateScrapDto` avec validation stricte du motif de déclassement
# critère d'acceptation
- [ ] La table `rebuts` est créée avec ses index et clés étrangères appropriées
- [ ] Le motif de rebut et l'origine de l'anomalie sont obligatoires
- [ ] La traçabilité vers l'agent à l'origine du constat de mise au rebut est garantie
- [ ] L'entité est prête à être intégrée au workflow de blocage définitif

---

# Titre : Tâche 5.2 - Application Mobile : Canal Rebut SAV pour Agent terrain (PHAOS / Distributeur)
# description
Cette tâche développe le flux mobile du canal `Rebut` SAV. Ce canal est réservé aux Agents terrain intervenant sous les profils habilités `PHAOS` et `Distributeur`. L'agent identifie le produit défectueux, sélectionne l'étape d'origine où le défaut a été constaté, détaille la nature de l'avarie, capture les clichés de preuve de l'avarie et valide la mise au rebut avec géolocalisation automatique.
# taches technique
- Développer l'écran mobile `RebutProduitScreen.tsx` sur l'application React Native
- Restreindre l'accès au canal Rebut aux profils `PHAOS` et `Distributeur` de l'Agent terrain
- Intégrer l'identification rapide du produit par scan QR code ou numéro de série
- Formulaire dédié : choix de l'origine (`Transfert`, `Vente`, `Distribution`), champ textuel détaillé du motif
- Capture photographique obligatoire montrant clairement la détérioration ou le défaut de fabrication
- Récupération automatique et inviolable des coordonnées GPS au moment de la validation
# critère d'acceptation
- [ ] Seuls les agents terrain sous profil PHAOS ou Distributeur peuvent déclarer une mise au rebut
- [ ] L'équipement doit être identifié avec certitude via son numéro de série ou son QR code
- [ ] Les photos de preuve du dommage sont obligatoires avant toute validation
- [ ] Les coordonnées GPS certifiées sont collectées sans saisie manuelle

---

# Titre : Tâche 5.3 - Moteur de mise au rebut SYSTEME PHAOS : Sortie de stock et blocage automatique
# description
Cette tâche développe le moteur transactionnel de sortie de stock et de blocage lors d'un rebut. Dès réception de la déclaration mobile, SYSTEME PHAOS capture le GPS et l'horodatage, historise l'événement dans la section **Rebut**, recalcule le stock avec **diminution définitive du stock** (-1), bascule le produit et le QR code au statut `Rebuté` et applique un **blocage automatique et irréversible** empêchant toute remise en circulation.
# taches technique
- Développer le contrôleur REST `POST /api/v1/sav/rebuts` avec prise en charge multipart des clichés
- Dans `RebutsService`, exécuter la transaction atomique TypeORM :
  - Consigner le dossier de rebut avec GPS et horodatage certifiés
  - Décrémenter définitivement le stock de l'entrepôt concerné (`stock_disponible -= 1`)
  - Basculer `statut_stock` du produit à `reforme` / `bloque` et ajouter le drapeau d'état `Rebuté`
  - Basculer immédiatement le statut du CodeQR à `bloque` avec motif automatique "Matériel rebuté"
  - Bloquer automatiquement le produit contre tout transfert, vente ou distribution ultérieure
- Historiser l'opération dans la section d'audit **Rebut**
- Émettre l'événement interne `sav.rebut.confirme` pour désactiver le produit sur l'ensemble des modules
# critère d'acceptation
- [ ] Le stock physique de l'entrepôt est immédiatement et automatiquement diminué de l'unité rebutée
- [ ] Le produit et son QR code passent au statut officiel `Rebuté`
- [ ] Le produit et son QR code sont automatiquement et définitivement **bloqués** contre toute utilisation future
- [ ] L'historique complet (motif, photos, GPS, date) est archivé dans la section Rebut du système

---

# Titre : Tâche 6.1 - Modélisation de l'entité Garantie (1 mois) et cycle de vie produit
# description
Cette tâche met en place le modèle de données assurant le suivi de la garantie légale d'un mois (30 jours) offerte sur les produits distribués ou vendus. Elle crée l'entité `Garantie`, gère le calcul du pourcentage de garantie restant en fonction de la date de prise en charge par le bénéficiaire, et assure la transition du statut produit vers `Sous-garantie`.
# taches technique
- Créer l'entité TypeORM `Garantie` avec colonnes `id` (UUID), `produit_id` (UUID, OneToOne vers Produit), `date_activation` (timestamptz), `date_expiration` (timestamptz), `statut` (enum: 'active', 'expiree'), `pourcentage_restant` (float calculé)
- Relier l'entité `Garantie` à `Produit` et `Utilisateur` (ou bénéficiaire)
- Implémenter la méthode `calculerPourcentageGarantie(dateActivation: Date, dateExpiration: Date): number`
- Générer et exécuter la migration de base de données PostgreSQL correspondante
- Définir le statut de conformité / stock étendu `SOUS_GARANTIE = 'sous_garantie'`
# critère d'acceptation
- [ ] La table `garanties` est créée avec succès en base de données
- [ ] La durée de garantie est rigoureusement initialisée sur une période de 1 mois (30 jours) à compter de l'activation
- [ ] La méthode de calcul du pourcentage restant restitue une valeur décroissante exacte comprise entre 100% et 0%
- [ ] Le produit associé est qualifié sous le statut `Sous-garantie` tant que la date d'expiration n'est pas atteinte

---

# Titre : Tâche 6.2 - Déclenchement automatique de la garantie lors de la distribution ou de la vente
# description
Cette tâche développe le mécanisme événementiel qui déclenche automatiquement l'activation de la garantie de 1 mois dès que la remise du produit au bénéficiaire est constatée (soit lors de la validation d'une vente terrain, soit lors de l'enregistrement d'une distribution gratuite ou subventionnée).
# taches technique
- Créer le service `GarantiesService` gérant le cycle de vie des garanties
- Implémenter le listener d'événement `@OnEvent('vente.validee')` activant automatiquement la garantie pour le produit vendu
- Implémenter le listener d'événement `@OnEvent('distribution.enregistree')` activant automatiquement la garantie pour le produit distribué
- Dans la transaction, enregistrer `date_activation = date_mouvement`, `date_expiration = date_activation + 1 mois`, `statut = 'active'`
- Basculer le statut du produit à `Sous-garantie` et tracer l'activation dans l'historique du cycle de vie
# critère d'acceptation
- [ ] Toute vente validée active instantanément une garantie d'un mois sur le produit concerné
- [ ] Toute distribution (gratuite ou subventionnée) active instantanément la garantie d'un mois
- [ ] La date d'activation correspond exactement à la date de remise constatée chez le bénéficiaire
- [ ] Le produit passe automatiquement au statut `Sous-garantie` sans intervention manuelle

---

# Titre : Tâche 6.3 - Interface Web Superadmin : Section GARANTIE avec affichage en mode liste
# description
Cette tâche conçoit l'écran Web de supervision des garanties au sein du tableau de bord Superadmin. La section **GARANTIE** affiche sous forme de liste exhaustive l'ensemble des équipements en circulation couverts par la garantie, le bénéficiaire rattaché, le statut produit `Sous-garantie`, ainsi qu'une barre de progression visuelle indiquant le pourcentage de garantie restant en temps réel.
# taches technique
- Créer la page Web `WarrantySupervisionPage.tsx` sous la route `/admin/garantie`
- Développer le service client API `warranty.service.ts` consommant l'endpoint `GET /api/v1/garanties`
- Concevoir le composant d'affichage en mode liste avec colonnes : Numéro de série, Modèle, Ménage/Bénéficiaire, Date de remise, Jauge du % restant, Statut
- Intégrer des alertes visuelles de proximité d'expiration (jaune à J-7, rouge à J-2 ou expiré)
- Intégrer un filtre dynamique par statut ('active', 'expiree') et barre de recherche par numéro de série
# critère d'acceptation
- [ ] La section GARANTIE affiche en mode liste tous les produits sous garantie active ou expirée
- [ ] Le pourcentage restant de chaque produit est calculé et actualisé dynamiquement
- [ ] Le statut `Sous-garantie` est clairement mis en évidence par un badge vert
- [ ] Le Superadmin peut rechercher instantanément un produit par son numéro de série pour vérifier sa couverture

---

# Titre : Tâche 6.4 - Modélisation du Suivi d'usage SAV et structure des ménages bénéficiaires
# description
Cette tâche conçoit le modèle de données dédié au suivi d'usage après distribution ou vente. Elle modélise l'entité `SuiviUsageSAV` comprenant le ménage bénéficiaire (avec clé `id_menage - nom_menage` persistée automatiquement à chaque mouvement), l'indicateur booléen de sensibilisation réalisée, les critères conditionnels d'utilisation et d'incident, et la note de satisfaction de 1 à 5 étoiles.
# taches technique
- Créer l'entité TypeORM `SuiviUsageSAV` avec colonnes `id` (UUID), `produit_id` (UUID, ManyToOne vers Produit), `agent_id` (UUID), `id_menage` (string), `nom_menage` (string), `sensibilisation_realisee` (boolean), `categorie_suivi` (enum: 'utilisation', 'incident'), `detail_utilisation` (enum: 'mauvaises_pratiques', 'jamais_utilise', 'utilise_regulierement_partiellement', nullable), `detail_incident` (enum: 'casse', 'defaut_fabrication', 'inadaptation_marmites_locales', 'poignee_desserree', 'allumage_difficile', nullable), `satisfaction_etoiles` (int, min: 1, max: 5), coordonnées GPS et `date_suivi` (timestamptz)
- Assurer l'indexation de `id_menage` et `produit_id` pour faciliter la recherche croisée
- Créer et exécuter la migration PostgreSQL de création de la table `suivi_usage_sav`
- Écrire le DTO de validation `CreateUsageFollowupDto` avec validation conditionnelle stricte (champs utilisation vs incident mutuellement cohérents)
# critère d'acceptation
- [ ] La table `suivi_usage_sav` est créée avec l'ensemble des contraintes d'intégrité requises
- [ ] La liste déroulante des ménages bénéficiaires est alimentée par les identifiants et noms enregistrés lors des mouvements antérieurs
- [ ] Le champ `satisfaction_etoiles` n'accepte que des entiers de 1 à 5
- [ ] Les options d'utilisation et d'incident respectent scrupuleusement les valeurs métier définies

---

# Titre : Tâche 6.5 - Application Mobile : Formulaire de Suivi d'usage SAV pour Agent terrain
# description
Cette tâche développe le formulaire mobile dédié au `Suivi d'usage` SAV, utilisable par l'Agent terrain sous les profils habilités `PHAOS` et `Distributeur`. Le formulaire intègre la sélection du ménage bénéficiaire (`id_ménage - nom_ménage`), le bouton cliquable `Sensibilisation réalisée`, le sélecteur conditionnel `Utilisation` / `Incident`, le composant d'évaluation par étoiles (1 à 5) et la capture GPS automatique.
# taches technique
- Créer l'écran mobile `SuiviUsageScreen.tsx` sur l'application React Native
- Restreindre l'accès au canal Suivi d'usage aux profils d'intervention `PHAOS` et `Distributeur`
- Intégrer la liste déroulante dynamique des ménages bénéficiaires filtrée selon les produits distribués sur la zone
- Concevoir le bouton toggle interactif `Sensibilisation réalisée` (état actif / inactif)
- Développer la sélection conditionnelle exclusive entre :
  - `Utilisation` : dropdown avec options (*mauvaises pratiques d'usage*, *jamais utilisé*, *utilisé régulièrement/partiellement*)
  - `Incident` : dropdown avec options (*casse*, *défaut de fabrication*, *incidents d'inadaptation aux habitudes culinaires / incompatibilité avec les ustensiles : marmites locales*, *poignée desserrée*, *allumage difficile*)
- Intégrer le composant de notation client `Rating satisfaction client` de 1 à 5 étoiles
- Capturer automatiquement la position GPS de l'appareil et l'horodatage lors du clic sur `Valider`
# critère d'acceptation
- [ ] L'Agent terrain sélectionne aisément le ménage bénéficiaire dans la liste déroulante formatée `id_ménage - nom_ménage`
- [ ] Le bouton `Sensibilisation réalisée` enregistre fidèlement l'action de sensibilisation
- [ ] La sélection conditionnelle affiche soit le menu des usages, soit le menu des incidents avec toutes les options prévues
- [ ] La note de satisfaction de 1 à 5 étoiles et les coordonnées GPS sont collectées et transmises lors de la validation

---

# Titre : Tâche 6.6 - Moteur de suivi d'usage SYSTEME PHAOS : Horodatage, GPS et historisation
# description
Cette tâche développe la logique backend de traitement et d'enregistrement du suivi d'usage dans SYSTEME PHAOS. Le service réceptionne la soumission mobile, valide la conformité des données déclarées, certifie les coordonnées GPS et l'horodatage, enregistre l'évaluation dans la base de données et l'historise dans la section dédiée **Suivi d'usage**.
# taches technique
- Développer le contrôleur REST `POST /api/v1/sav/suivi-usage` protégé par les guards JWT et rôles
- Dans `SuiviUsageService`, enregistrer la transaction complète dans la table `suivi_usage_sav`
- Lier la fiche de suivi d'usage au produit, à la garantie en cours et au ménage bénéficiaire
- Historiser l'opération dans la section d'audit **Suivi d'usage** accessible depuis les portails de supervision
- Émettre l'événement interne `sav.suivi_usage.enregistre` pour notifier le Superadmin de l'apparition éventuelle d'un incident
# critère d'acceptation
- [ ] Le dossier de suivi d'usage est persisté avec succès avec son horodatage et sa localisation GPS certifiée
- [ ] L'historique complet est consultable dans la section Suivi d'usage de SYSTEME PHAOS
- [ ] Si un incident est déclaré, une alerte d'attention est générée pour faciliter l'arbitrage ultérieur du Superadmin
- [ ] Les données de satisfaction et de sensibilisation sont immédiatement consolidées pour les rapports statistiques

---

# Titre : Tâche 6.7 - Interface Web Superadmin : Revue de suivi d'usage et arbitrage SAV (Retour vs Rebut)
# description
Cette tâche conçoit l'interface d'arbitrage Superadmin pour le traitement des fiches de suivi d'usage, particulièrement lorsqu'un incident est rapporté. Le Superadmin contrôle la validité de la garantie (1 mois) du produit concerné, instruit le dossier de suivi d'usage puis oriente le matériel vers l'un des deux flux opérationnels d'arbitrage : réintégration via le flux **Retour** (`*Retour`) ou déclassement définitif via le flux **Rebut** (`*Rebut`).
# taches technique
- Créer la page Web d'arbitrage SAV `SavArbitrationPage.tsx` sous la route `/admin/sav/arbitrage`
- Développer la vue d'instruction affichant : Produit, Ménage, État de la garantie (% restant et statut), Synthèse de l'incident ou de l'usage, Position GPS
- Intégrer les deux boutons d'action décisionnels :
  - Bouton `*Retour` : bascule le dossier vers la procédure de Retour produit (Tâche 4.3), planifiant la remise en stock après contrôle
  - Bouton `*Rebut` : bascule le dossier vers la procédure de Rebut (Tâche 5.3), actant la sortie de stock et le blocage irréversible du produit/QR
- Tracer la décision d'arbitrage dans le dossier SAV avec mention de l'administrateur, date et motif décisionnel
# critère d'acceptation
- [ ] Le Superadmin visualise en un coup d'œil l'éligibilité de la garantie du produit et la nature de l'incident remonté par l'agent terrain
- [ ] Le clic sur `*Retour` redirige le flux vers l'entrée en stock et l'actualisation du statut en `En stock`
- [ ] Le clic sur `*Rebut` déclenche la diminution définitive du stock et le blocage automatique du produit et du QR code
- [ ] Chaque arbitrage est consigné de façon inaltérable dans le registre d'audit SAV de SYSTEME PHAOS
