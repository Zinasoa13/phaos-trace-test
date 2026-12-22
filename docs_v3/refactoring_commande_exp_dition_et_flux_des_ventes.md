# Titre : Tâche 2.1 - Suppression de la fonctionnalité Commande et autonomisation du module Expédition / Livraison

# description
Cette tâche supprime la fonctionnalité existante de gestion/synchronisation de commande (création de commande, réservation de produits, interface `/admin/commandes`) tout en conservant et rendant totalement autonomes les opérations d'**Expédition** et de **Livraison** opérées par l'Agent terrain PHAOS et arbitrées par le Superadmin. L'entité `Expedition` devient une entité opérationnelle indépendante sans dépendance obligatoire à une entité `Commande`.

# taches technique
- **Suppression du module Commande (Backend, Web & Mobile)** :
  - Supprimer ou désactiver les contrôleurs, services, DTOs et routes dédiés à la synchronisation et réservation de commande (`CommandesController`, `CommandesService`, `POST /api/v1/commandes/synchroniser`, table de jointure `commande_produits`).
  - Retirer la page Web `OrdersManagementPage.tsx` (`/admin/commandes`) et son entrée dans le menu de navigation Superadmin.
  - Retirer la sélection de commande dans les écrans mobiles et adapter l'API pour lister directement les expéditions ou lots de produits à expédier.
- **Autonomisation de l'entité `Expedition` (Backend NestJS)** :
  - Refactorer l'entité TypeORM `Expedition` pour supprimer la contrainte obligatoire `commande_id` (ou rendre le lien nul/obsolète) et porter directement : `id` (UUID), `reference_expedition` (string), `agent_id` (UUID), `entrepot_source_id` (UUID), `entrepot_destination_id` (UUID, nullable), `etape` (enum: `'debut_expedition'`, `'livraison'`), `statut` (enum: `'en_cours'`, `'livre'`, `'valide'`, `'bloque'`), `quantite_expediee` (int), `quantite_livree` (int), `quantite_brouillon_deduction` (int), `bon_livraison_dolibarr_ref` (string, nullable), `photos_chargement` (jsonb), `photos_livraison` (jsonb), coordonnées GPS départ/arrivée et horodatages.
  - Associer directement les produits/numéros de série à l'expédition via une table `expedition_produits`.

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/commandes/` — suppression des endpoints et services de gestion/réservation de commandes.
  - `apps/api/src/modules/expeditions/entities/expedition.entity.ts` — suppression de la dépendance obligatoire à `Commande` et ajout des relations directes produits/entrepôts.
  - `apps/api/src/modules/expeditions/expeditions.controller.ts` & `expeditions.service.ts` — adaptation des endpoints autonomes d'expédition.
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/commandes/OrdersManagementPage.tsx` — suppression de la vue Commande.
  - `apps/web/src/components/layout/Sidebar.tsx` & `apps/web/src/routes/` — retrait du menu Commande et conservation du suivi Expéditions / Livraisons.

# critère d'acceptation
- [ ] L'interface et les endpoints de gestion/réservation de commande sont supprimés.
- [ ] Une expédition peut être créée, suivie et livrée de manière 100 % autonome sans commande préalable.
- [ ] Aucune référence orpheline vers l'entité `Commande` ne bloque la compilation Backend, Web ou Mobile.

---

# Titre : Tâche 2.2 - Expédition autonome (Départ & Livraison mobile) et synchronisation Dolibarr

# description
Cette tâche adapte les écrans mobiles et les services backend permettant à l'Agent terrain sous profil `PHAOS` d'initier un départ d'expédition et de confirmer une livraison avec photos obligatoires, coordonnées GPS certifiées et horodatage. À la livraison, Dolibarr génère le Bon de livraison (BL) et SYSTEME PHAOS place la quantité à déduire en statut **brouillon** en attente de validation Superadmin.

# taches technique
- **Mobile — Début d'expédition (`ExpeditionDepartScreen.tsx`)** :
  - Permettre à l'Agent terrain (`PHAOS`) de sélectionner directement l'entrepôt/destination et les produits/lots à expédier (sans passer par une commande).
  - Exiger la capture de photos du chargement (`photos_chargement`) et collecter automatiquement les coordonnées GPS certifiées via `expo-location`.
  - Appeler `POST /api/v1/expeditions/depart` : basculer l'expédition en statut `en_cours` et comptabiliser les unités en transit.
- **Mobile — Confirmation de livraison (`ExpeditionLivraisonScreen.tsx`)** :
  - Sélectionner l'expédition en cours, capturer obligatoirement les photos de déchargement (`photos_livraison`), récupérer le GPS d'arrivée et soumettre vers `POST /api/v1/expeditions/livraison`.
- **Backend & Synchronisation Dolibarr** :
  - À la livraison, appeler Dolibarr API pour générer le Bon de livraison (BL) officiel et récupérer sa référence (`bon_livraison_dolibarr_ref`).
  - Consigner `quantite_brouillon_deduction` dans SYSTEME PHAOS sans décrémenter définitivement le stock tant que le Superadmin n'a pas validé.

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/expeditions/expeditions.controller.ts` & `expeditions.service.ts` — endpoints `POST /depart` et `POST /livraison`.
  - `apps/api/src/modules/dolibarr/dolibarr-expedition.service.ts` — génération du Bon de livraison Dolibarr et gestion des unités en transit.
- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/ExpeditionDepartScreen.tsx` & `ExpeditionLivraisonScreen.tsx` — formulaires autonomes avec caméra et GPS.

# critère d'acceptation
- [ ] L'Agent terrain PHAOS initie le départ et confirme la livraison avec photos et GPS sans référence de commande.
- [ ] Les unités passent en transit au départ et un Bon de livraison Dolibarr est rattaché à la livraison.
- [ ] La quantité à déduire reste strictement en statut **brouillon** jusqu'à l'arbitrage du Superadmin.

---

# Titre : Tâche 2.3 - Interface Web Superadmin : Rapprochement BL vs Brouillon et arbitrage (Valider / Traiter / Bloquer)

# description
Cette tâche maintient et adapte l'interface Web Superadmin de contrôle des expéditions livrées. Le Superadmin compare la quantité du Bon de livraison Dolibarr avec la quantité brouillon système : en cas de conformité il clique sur `Valider` (diminution définitive du stock dans Dolibarr) ; en cas d'écart il déclare une anomalie (`Alerte`), puis arbitre soit par `Traiter` (régularisation stock et clôture alerte), soit par `Bloquer` (statut `bloque` et verrouillage des produits).

# taches technique
- **Page Web `ExpeditionsReconciliationPage.tsx` (`/admin/expeditions`)** :
  - Afficher la liste des expéditions livrées avec comparaison côte à côte : Quantité expédiée, Quantité Bon de livraison (BL) Dolibarr, Quantité brouillon PHAOS, photos de départ/arrivée et positions GPS.
- **Validation nominale (`POST /api/v1/expeditions/:id/valider`)** :
  - Lorsque les quantités concordent, valider l'expédition (`statut = 'valide'`), solder le brouillon et déclencher la décrémentation définitive du stock dans Dolibarr.
- **Gestion des écarts et arbitrage (`anomalie`, `traiter`, `bloquer`)** :
  - `POST /api/v1/expeditions/:id/anomalie` : créer une entrée critique dans la section **Alerte** en cas d'écart constaté.
  - `POST /api/v1/expeditions/:id/traiter` : appliquer la régularisation de stock sur Dolibarr et clôturer l'alerte.
  - `POST /api/v1/expeditions/:id/bloquer` : passer l'expédition à `bloque` et verrouiller les produits contre tout mouvement ultérieur.

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/expeditions/expeditions.controller.ts` & `expeditions.service.ts` — routes `/valider`, `/anomalie`, `/traiter`, `/bloquer`.
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/expeditions/ExpeditionsReconciliationPage.tsx` — tableau de rapprochement et boutons d'arbitrage Superadmin.

# critère d'acceptation
- [ ] Le Superadmin rapproche le BL Dolibarr et le brouillon système indépendamment de toute commande.
- [ ] Le clic sur `Valider` ou `Traiter` applique la diminution définitive du stock sur Dolibarr.
- [ ] Le clic sur `Bloquer` verrouille définitivement l'expédition et les produits associés.

---

# Titre : Tâche 3.1 - Authentification PIN (Agent terrain & Revendeur) et masquage du rôle Revendeur dans l'admin

# description
Cette tâche met en conformité la gestion des comptes et l'authentification mobile pour les deux profils commerciaux : **Agent terrain simple** et **Revendeur**. Dans l'interface d'administration Web, le rôle `REVENDEUR` est conservé dans l'énumération backend de l'entité `Utilisateur`, mais retiré de la liste déroulante de création manuelle de compte par le Superadmin (car un compte revendeur est créé automatiquement après validation d'une vente à revendeur). Le Superadmin crée uniquement l'Agent terrain simple avec numéro de téléphone + code PIN, et dispose d'un bouton **« Copier les identifiants »**.

# taches technique
- **Backend API (`Utilisateur` & `Auth`)** :
  - Conserver `REVENDEUR` dans l'enum `RoleUtilisateur` de l'entité `Utilisateur` (ne surtout pas le supprimer du modèle).
  - Ajouter/vérifier les colonnes `telephone` (unique, indexé) et `code_pin_hash` (nullable, stockage strictement hashé bcrypt/argon2, jamais en clair) sur `Utilisateur`.
  - Implémenter l'endpoint d'authentification mobile par téléphone + code PIN (`POST /api/v1/auth/login-pin`) pour les rôles `AGENT_TERRAIN` et `REVENDEUR` (avec limitation des tentatives de connexion), tout en conservant le login email + mot de passe pour les responsables.
- **Frontend Web Admin (`Création de compte`)** :
  - Retirer l'option `Revendeur` du sélecteur (`<select>`) de rôle dans le formulaire de création de compte Superadmin.
  - Adapter le formulaire de création d'un **Agent terrain simple** : Nom, Prénom, Numéro de téléphone, Rôle (`Agent terrain simple`), Code PIN.
  - Ajouter l'action **« Copier les identifiants »** après création pour copier en un clic le format :
    ```text
    PHAOS TRACE — Identifiants de connexion
    Identifiant : 0341234567
    Code PIN : 2584
    ```

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/users/entities/user.entity.ts` — conservation de `REVENDEUR` dans l'enum et champs `telephone` + `code_pin_hash`.
  - `apps/api/src/modules/auth/auth.controller.ts` & `auth.service.ts` — support connexion `telephone + code_pin` avec rate-limiting.
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/admin/UsersManagementPage.tsx` (et composant formulaire création utilisateur) — retrait de `Revendeur` dans le dropdown, champs PIN pour Agent terrain et bouton « Copier les identifiants ».
- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/LoginScreen.tsx` — onglet/mode connexion par Numéro de téléphone + Code PIN pour Agent terrain et Revendeur.

# critère d'acceptation
- [ ] L'enum `REVENDEUR` existe toujours dans l'entité `Utilisateur` en backend, mais n'apparaît plus dans le champ de sélection de rôle lors de la création de compte admin.
- [ ] Le Superadmin crée un Agent terrain simple avec téléphone + PIN et copie ses identifiants en un clic.
- [ ] L'Agent terrain simple et le Revendeur se connectent sur mobile via leur numéro de téléphone et leur code PIN (stocké uniquement sous forme de hash).

---

# Titre : Tâche 3.2 - Modélisation des entités Vente (3 canaux), Ménages en attente de vente et Compte Revendeur

# description
Cette tâche structure le modèle de données supportant les **3 parcours de vente** distincts :
1. **Vente à revendeur** (par l'Agent terrain simple) avec génération automatique du code PIN et création automatique du compte `REVENDEUR` à la validation.
2. **Vente à un client final (ménage) par l'Agent terrain** via la sélection d'un ménage dont le statut de vente est **« Non validée »** (sans bailleur, ministère ni projet).
3. **Vente à un client final (ménage) par le Revendeur** via scan/saisie du QR code du foyer et saisie complète des informations de l'acheteur.

# taches technique
- **Entité `Vente` (`ventes`)** :
  - Définir l'enum `TypeVente` : `'VENTE_REVENDEUR'`, `'VENTE_MENAGE_AGENT'`, `'VENTE_MENAGE_REVENDEUR'`.
  - Colonnes principales : `id` (UUID), `type_vente` (enum), `vendeur_agent_id` (UUID, utilisateur connecté), `revendeur_cree_id` (UUID, nullable, lien vers le compte `REVENDEUR` créé), `menage_id` (UUID, nullable), `qr_code_foyer` (string, nullable), `nom_acheteur` (string), `telephone_acheteur` (string), `adresse_village_fokontany` (string), `taille_menage` (int, nullable), `prix_unitaire` (decimal), `montant_total` (decimal), `moyen_paiement` (enum), `statut_paiement` (`'paye'`), `latitude` (float), `longitude` (float), `date_vente` (timestamptz).
  - Relier `Vente` aux produits/numéros de série vendus (`vente_produits`) et aux pièces justificatives (`PiecePreuve`).
- **Statut de vente sur l'entité `Menage` (`menages`)** :
  - Ajouter le champ `statut_vente` (enum: `'NON_VALIDEE'`, `'VALIDEE'`) permettant d'exposer au mobile de l'Agent terrain la liste des ménages en attente de validation de vente.

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/ventes/entities/vente.entity.ts` — entité `Vente` supportant les 3 types de vente.
  - `apps/api/src/modules/menages/entities/menage.entity.ts` — ajout du champ `statut_vente` (`NON_VALIDEE` / `VALIDEE`).
  - `apps/api/src/migrations/` — migration PostgreSQL pour `ventes` et `menages.statut_vente`.

# critère d'acceptation
- [ ] L'entité `Vente` distingue explicitement les 3 types : `VENTE_REVENDEUR`, `VENTE_MENAGE_AGENT`, `VENTE_MENAGE_REVENDEUR`.
- [ ] Les champs acheteur (`nom_acheteur`, `telephone_acheteur`, `adresse_village_fokontany`, `taille_menage`, `qr_code_foyer`) et preuves sont modélisés.
- [ ] Les ménages disposent d'un statut `statut_vente = 'NON_VALIDEE'` filtrable pour l'Agent terrain.

---

# Titre : Tâche 3.3 - Backend Ventes : Canal Vente à Revendeur (création auto compte + PIN) & Synchronisation Dolibarr

# description
Cette tâche implémente la logique métier backend des 3 canaux de vente, et particulièrement la **création automatique du compte Revendeur** avec génération sécurisée d'un code PIN lors de la validation d'une vente à revendeur par l'Agent terrain. Elle assure également l'enregistrement du paiement comme `payé`, le passage des produits/QR à `vendu` (ou transfert vers le stock revendeur selon le flux) et la synchronisation vers Dolibarr (diminution de stock, facture payée, fiche produit).

# taches technique
- **Canal 1 — `POST /api/v1/ventes/revendeur` (Agent terrain → Revendeur)** :
  - Vérifier l'unicité du numéro de téléphone du revendeur (si le compte existe déjà, rattacher la vente sans doublon ; sinon préparer la création).
  - Générer automatiquement un code PIN aléatoire sécurisé côté backend (ex. 4 à 6 chiffres), stocker uniquement son hash (`code_pin_hash`) et créer le compte utilisateur avec le rôle `REVENDEUR` uniquement une fois la vente validée.
  - Retourner le code PIN généré une seule fois dans la réponse de confirmation afin que l'agent puisse le communiquer au revendeur.
- **Canal 2 — `GET /api/v1/ventes/menages-non-valides` & `POST /api/v1/ventes/menage-agent` (Agent terrain → Ménage)** :
  - Exposer la liste des ménages ayant `statut_vente = 'NON_VALIDEE'` (sans filtre ni exigence de bailleur, ministère ou projet).
  - À la validation de la vente, basculer le ménage à `statut_vente = 'VALIDEE'`, marquer le paiement `payé`, enregistrer GPS/preuves et mettre à jour le produit/QR.
- **Canal 3 — `POST /api/v1/ventes/menage-revendeur` (Revendeur → Client final)** :
  - Enregistrer les données du formulaire mobile revendeur (QR code du foyer, nom acheteur, téléphone, village/fokontany, taille du ménage, GPS, produits, paiement `payé`).
- **Synchronisation Dolibarr (`synchroniserVenteDolibarr`)** :
  - Décrémenter le stock Dolibarr, générer la facture client au statut `payée`, mettre à jour la fiche produit Dolibarr et émettre l'événement `vente.validee` (activation garantie 1 mois).

# fichiers concernés
- **Backend API (`apps/api`)** :
  - `apps/api/src/modules/ventes/ventes.controller.ts` — endpoints dédiés aux 3 canaux et listing des ménages non validés.
  - `apps/api/src/modules/ventes/ventes.service.ts` — transaction atomique, génération PIN + création compte `REVENDEUR`, mise à jour `statut_vente` ménage et synchronisation Dolibarr.
  - `apps/api/src/modules/ventes/dto/` — `CreateVenteRevendeurDto`, `CreateVenteMenageAgentDto`, `CreateVenteMenageRevendeurDto`.

# critère d'acceptation
- [ ] Lors d'une vente à revendeur validée, un compte `REVENDEUR` unique est créé automatiquement avec un PIN hashé en base (et non créé si la vente échoue ou reste en brouillon hors-ligne).
- [ ] L'endpoint `menages-non-valides` retourne uniquement les ménages au statut `NON_VALIDEE` sans exiger de projet/bailleur/ministère.
- [ ] Pour les 3 canaux, le paiement est automatiquement enregistré comme `payé`, le GPS et l'horodatage sont certifiés, et Dolibarr est synchronisé (stock + facture payée).

---

# Titre : Tâche 3.4 - Application Mobile : Séparation des 3 parcours de vente (Agent terrain simple vs Revendeur)

# description
Cette tâche implémente dans l'application mobile les interfaces distinctes selon le rôle connecté afin d'éviter toute confusion entre les 3 opérations commerciales :
- **Si connecté en `AGENT_TERRAIN` (Agent terrain simple)** : accès à deux canaux distincts :
  1. **« Vente à revendeur »** (saisie des infos du revendeur, produits, quantités, preuves photo, affichage du code PIN généré automatiquement).
  2. **« Vente à un client final (ménage) »** (sélection directe dans la liste synchronisée des ménages dont la vente est « Non validée », sans bailleur, ministère ni projet).
- **Si connecté en `REVENDEUR`** : accès direct au formulaire **« Enregistrer une vente »** vers le client final reprenant la maquette mobile (QR code du foyer, Nom de l'acheteur, Téléphone, Village / Fokontany, Taille du ménage, Latitude/Longitude et bouton « Utiliser ma position »).

# taches technique
- **Routage par rôle mobile (`AppNavigator`)** :
  - Afficher le sélecteur de canal (`Vente à revendeur` vs `Vente à client final`) uniquement pour `AGENT_TERRAIN`.
  - Afficher directement le formulaire `Enregistrer une vente` (client final) pour `REVENDEUR`.
- **Écran 1 — `VenteRevendeurScreen.tsx` (Agent terrain → Revendeur)** :
  - Champs : Nom du revendeur / acheteur, Numéro de téléphone, Adresse / village / fokontany, Sélection/scan des produits et quantités, Preuves photographiques obligatoires, Affichage du Code PIN généré automatiquement par le système après validation (avec bouton copier/partager).
- **Écran 2 — `VenteMenageAgentScreen.tsx` (Agent terrain → Ménage non validé)** :
  - Charger et afficher la liste des ménages au statut **« Non validée »** (`GET /api/v1/ventes/menages-non-valides`, avec support cache hors-ligne).
  - Masquer totalement les champs Bailleur, Ministère et Projet.
  - Permettre la sélection du ménage, l'ajout des produits/preuves, la capture GPS et la validation.
- **Écran 3 — `VenteClientFinalRevendeurScreen.tsx` (Revendeur → Client final)** :
  - Reproduire fidèlement le formulaire de référence :
    - Titre : **« Enregistrer une vente »** / Sous-titre : *« Scannez ou saisissez le QR code du foyer, puis identifiez l'acheteur. »*
    - Champs : `QR code du foyer` (scan caméra ou saisie manuelle ex. `PT-002-000077`), `Nom de l'acheteur`, `Téléphone` (`+261 34 00 000 00`), `Village / Fokontany`, `Taille du ménage`, `Latitude` & `Longitude` (`auto`) avec bouton **« Utiliser ma position »**, produits/paiement et bouton **« Enregistrer la vente »**.

# fichiers concernés
- **Application Mobile (`apps/mobile`)** :
  - `apps/mobile/src/screens/ventes/VenteRevendeurScreen.tsx` — formulaire vente à revendeur + affichage PIN généré.
  - `apps/mobile/src/screens/ventes/VenteMenageAgentScreen.tsx` — sélection ménage « Non validée » sans projet/bailleur/ministère.
  - `apps/mobile/src/screens/ventes/VenteClientFinalRevendeurScreen.tsx` — formulaire revendeur avec QR code foyer, infos acheteur et bouton « Utiliser ma position ».
  - `apps/mobile/src/services/ventes.api.ts` & `apps/mobile/src/navigation/` — appels API et routage strict selon `AGENT_TERRAIN` vs `REVENDEUR`.

# critère d'acceptation
- [ ] L'Agent terrain simple voit uniquement ses 2 parcours (Vente à revendeur et Vente à ménage « Non validée ») et ne voit aucun sélecteur de bailleur, ministère ou projet.
- [ ] Le Revendeur accède au formulaire « Enregistrer une vente » comportant le scan/saisie du QR code du foyer, les informations complètes de l'acheteur et le bouton « Utiliser ma position ».
- [ ] Les 3 parcours sont clairement séparés dans la navigation mobile et supportent la synchronisation fiable des preuves et coordonnées GPS.

---

# Titre : Tâche 3.5 - Interface Web : Historique unifié et audit des 3 canaux de vente

# description
Cette tâche met à jour la page Web d'historique des ventes (`/admin/ventes`) pour permettre au Superadmin et au Responsable d'entreprise de consulter, filtrer et auditer l'ensemble des ventes selon leur canal (**Vente à revendeur**, **Vente ménage par agent**, **Vente ménage par revendeur**), avec visualisation des preuves, coordonnées GPS, factures Dolibarr et statut des comptes revendeurs créés.

# taches technique
- **Page Web `SalesHistoryPage.tsx` (`/admin/ventes`)** :
  - Ajouter un filtre et un badge distinctif pour le **Type de vente** (`Vente à revendeur`, `Vente ménage (Agent)`, `Vente ménage (Revendeur)`).
  - Afficher pour chaque transaction : l'auteur de la vente (Agent terrain ou Revendeur), l'acheteur (Revendeur ou Ménage + QR foyer), les produits/numéros de série, le montant encaissé (`Payé`), le lien facture Dolibarr, les photos de preuve et la position GPS sur carte.
  - Permettre l'export Excel / CSV incluant la colonne `Type de vente`.

# fichiers concernés
- **Frontend Web (`apps/web`)** :
  - `apps/web/src/pages/ventes/SalesHistoryPage.tsx` — tableau filtrable par canal de vente, modale de détails preuves/GPS et export CSV/Excel.
  - `apps/web/src/services/ventes.api.ts` — consommation des filtres par `type_vente`.

# critère d'acceptation
- [ ] Le Superadmin et le Responsable d'entreprise distinguent clairement les 3 types de ventes dans l'historique Web.
- [ ] Chaque fiche détaillée affiche les preuves photographiques, les coordonnées GPS certifiées et la référence de facture Dolibarr.
- [ ] L'export Excel/CSV restitue fidèlement l'ensemble des colonnes et canaux de vente.