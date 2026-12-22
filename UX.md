SPÉCIFICATION UX FONCTIONNELLE — PHAOS TRACE
Version : 1.0
Date : 23 novembre 2026
Perspective : Lead UX Designer & Architecte Fonctionnel
Périmètre : Web + Mobile
Référentiels : Diagramme de classes PHAOS TRACE du 31/10/2026 et Flowchart complet V2 du 27/10/2026.
Principes de conception et de conformité
Cette spécification doit servir de référence pour concevoir les interfaces de PHAOS TRACE et guider leur développement.

Trois principes structurent toute l'expérience :
1. Une interface adaptée au rôle : chaque utilisateur ne voit et ne manipule que les fonctionnalités autorisées par son rôle et son canal d'accès.
2. Une traçabilité fondée sur les données : chaque opération doit être cohérente avec les entités du MCD, notamment Produit, Equipement, MouvementStock, LigneMouvementStock, Depot, QRCode, PreuveTerrain et Utilisateur.
3. Une saisie adaptée au contexte : le Web privilégie l'administration, la consultation et les opérations de gestion ; le Mobile privilégie les opérations terrain, le scan et la collecte de preuves.
Règle fonctionnelle non négociable : les seuls types de mouvement proposés dans toute l'application sont :
- Distribution
- Transfert
- Expédition
La vente ne doit apparaître ni comme choix, ni comme action, ni comme étape de mouvement dans les interfaces décrites ci-dessous.

Les éléments non explicitement établis par les diagrammes seront signalés comme points à vérifier, plutôt que transformés en règles fonctionnelles supposées.
1. Matrice Rôles × Fonctionnalités × Supports
1.1. Convention des supports
- Web : administration, paramétrage des comptes, intégration des produits, import Excel, consultation et suivi.
- Mobile : scan QR, identification d'une unité ou d'un lot, saisie d'un mouvement, collecte de preuves et validation de réception.
- Web + Mobile : fonctionnalité accessible sur les deux supports, avec des capacités adaptées à chaque interface.
- À vérifier : le rôle ou l'autorisation n'est pas suffisamment défini dans les sources.
1.2. Matrice fonctionnelle
Fonctionnalités	Super Admin	Responsable entreprise	Responsable produit / stock
1. Gestion des comptes et accès	Web	Web, gestion de ses utilisateurs selon autorisation	Consultation selon autorisation
2. Intégration des produits	Web	Consultation	Web
3. Génération QR codes	Web	Consultation	Web
4. Premier enregistrement en stock	Web	Consultation	Web
5. Premier enregistrement d'un mouvement	Selon autorisation	Mobile	Mobile
6. Choix du type de mouvement	Selon autorisation	Mobile selon rôle	Mobile
7. Recherche série / lot	Web + Mobile	Web + Mobile	Web + Mobile
8. Historique	Web	Web	Web + Mobile


Fonctionnalités	Agent terrain collecte	Agent dépôt / logistique	Agent distribution / livraison	Ministère	Bailleur
1. Gestion des comptes	Non	Non	Non	À vérifier	À vérifier
2. Intégration produit	Non	Non	Non	Non	Non
3. QR codes	Scan Mobile	Scan Mobile	Scan Mobile	Consultation à vérifier	Consultation à vérifier
4. Premier stock	Non	Non	Non	Non	Non
5. Enregistrement mouvement	Mobile	Mobile	Mobile	Non	Non
6. Choix du mouvement	Selon mission	Transfert / expédition	Distribution / expédition	Non	Non
7. Recherche série / lot	Mobile	Mobile	Mobile	À vérifier	À vérifier
8. Historique	Ses opérations, si autorisé	Ses opérations, si autorisé	Ses opérations, si autorisé	À vérifier	À vérifier


Précision importante sur les agents : les flowcharts ne présentent pas une nomenclature officielle de trois rôles d'agents terrain distincts. Ils identifient plusieurs intervenants opérationnels. Pour rendre l'UX exploitable, je les regroupe en trois profils fonctionnels, sans prétendre qu'il s'agit de trois rôles déjà inscrits dans le MCD :
1. Agent de collecte et d'enregistrement.
2. Agent de dépôt et de logistique (origine / destination).
3. Agent de distribution et de livraison.
L'intervenant commercial présent dans certains flowcharts n'est pas intégré comme profil de mouvement autonome : les processus de vente sont hors périmètre de cette spécification.
2. Référentiel fonctionnel commun : lecture du MCD
Avant de détailler les parcours, il faut fixer la correspondance entre les écrans et les données métier.
2.1. Entités structurantes
A. Organisation et accès

(Organisation) (Utilisateur) (Abonnement)

L'organisation représente l'entreprise. L'utilisateur est rattaché à une organisation et possède un rôle ainsi qu'un statut de compte.
B. Référencement des produits

(Produit) (Equipement) (QRCode)

Le produit représente le modèle ou la référence. L'équipement représente l'unité physique, identifiée par son numéro de série et éventuellement son numéro de lot. Le QR code identifie l'équipement.
C. Stock et mouvements

(Depot) (MouvementStock) (LigneMouvementStock)

Le mouvement enregistre une opération, son type, sa quantité, son origine, sa destination, sa date et son statut. Les lignes détaillent les unités ou lots concernés.
D. Justificatifs et preuves

(PreuveTerrain) (DocumentJustificatif)

Les preuves terrain comprennent le type de preuve, le fichier, les coordonnées GPS et la date de capture. Les documents justificatifs possèdent leur propre référence et leur type.
E. États et contrôles

(StatutProduit) (StatutEquipement) (StatutMouvement) (StatutQR) (StatutAffectation)

Ces énumérations déterminent les états affichés, les opérations autorisées et les blocages éventuels.
2.2. Les données essentielles à respecter
Entité	Attributs importants pour l'UX
Organisation	idOrganisation, nomOrganisation, typeOrganisation, statutOrganisation
Utilisateur	idUtilisateur, nom, email, role, statutCompte
Produit	idProduit, modele, dimensions, poids, variante
Equipement	idEquipement, numeroSerie, numeroLot, statutEquipement, dateReferencement
QRCode	idQR, statut, dateEtiquetage
Depot	idDepot, nomDepot, localisation
MouvementStock	idMouvement, typeMouvement, quantiteEnvoyee, quantiteRecue, dateMouvement, statutMouvement
LigneMouvementStock	idLigneMouvement, numeroLot, controleReception
PreuveTerrain	idPreuve, typePreuve, urlFichier, coordonneesGPS, dateCapture
DocumentJustificatif	idDocument, typeDocument, nomFichier, urlFichier, dateImport


2.3. Règle d'identification : produit, équipement, série et lot
C'est une distinction centrale pour la conception UX.

PRODUIT

Référence / modèle / caractéristiques

Possède des unités physiques

ÉQUIPEMENT

Identifiant unique : idEquipement

Numéro de série + numéro de lot éventuel

Identification physique

QR CODE

Identifiant associé à l'équipement

(Actif / Attribué)

Le numéro de série identifie une unité physique unique. Le numéro de lot regroupe plusieurs unités partageant une référence de lot.

Le MCD prévoit numeroSerie et numeroLot dans Equipement, avec numeroLot facultatif. Le flowchart de référencement prévoit également l'attribution du QR à l'unité physique, avec référence + lot + numéro de série.

Conséquence UX : il ne faut jamais présenter le numéro de lot comme s'il identifiait systématiquement une unité unique.
3. UX détaillée par rôle
3.1. Super Admin
(Web) (Mobile : non prévu)
A. Objectif et contexte
Le Super Admin représente l'administration centrale de PHAOS TRACE.

Son interface doit lui permettre de gérer les organisations, les utilisateurs et les accès, ainsi que les opérations globales d'intégration et de contrôle des données dans les limites des huit fonctionnalités.

Il ne doit pas être confondu avec le Responsable Entreprise : son périmètre est transversal.
B. Parcours utilisateur
Parcours 1 — Gestion des organisations et comptes
1. Se connecter à PHAOS TRACE.
2. Accéder à l'espace d'administration.
3. Afficher la liste des organisations.
4. Ouvrir une organisation.
5. Consulter ses informations et son statut.
6. Consulter les utilisateurs rattachés.
7. Créer un utilisateur ou modifier ses informations.
8. Attribuer un rôle.
9. Enregistrer les modifications.
10. Vérifier le statut du compte.
Parcours 2 — Intégration des produits

Alignement sur le flowchart 01_referencement_import.
1. Sélectionner l'organisation concernée.
2. Accéder au référencement des produits.
3. Consulter ou préparer le fichier Excel standard.
4. Importer le fichier.
5. Vérifier le mapping des colonnes.
6. Soumettre les données au moteur CTRL.
7. Consulter le résultat des contrôles.
8. Si conforme : afficher les fiches produits et les lots créés.
9. Si non conforme : afficher le rapport d'erreurs par ligne.
10. Corriger le fichier et recommencer l'import.
Parcours 3 — QR codes
1. Accéder aux équipements créés.
2. Consulter les équipements sans QR attribué.
3. Déclencher la génération des QR codes.
4. Consulter les QR générés.
5. Associer chaque QR à son équipement.
6. Exporter ou imprimer les étiquettes.
7. Consulter leur état.
C. Écrans et composants
Écran	Composants et interactions
Connexion	Email, mot de passe, validation
Administration	Liste des organisations et accès aux comptes
Organisations	Recherche, filtres, fiche organisation
Utilisateurs	Liste, création, modification, rôle, statut
Import produits	Sélection fichier, mapping, aperçu des données
Contrôle d'import	Résumé, erreurs par ligne, correction et nouvel import
QR codes	Liste des équipements, statut QR, export, impression
Recherche globale	Recherche série ou lot
Historique	Liste filtrable des mouvements et opérations


D. Règles et garde-fous
- Un utilisateur doit être associé à une organisation conformément à la relation du MCD.
- Le rôle et le statut du compte doivent être contrôlés avant l'accès.
- Un QR code ne peut pas être attribué arbitrairement à plusieurs équipements.
- Un équipement doit exister avant son association à un QR code.
- Un import comportant des doublons, références incorrectes ou champs obligatoires manquants ne doit pas être validé.
- Les erreurs doivent être identifiables ligne par ligne.
- L'accès transversal du Super Admin doit rester distinct des autorisations des utilisateurs d'entreprise.
\(Point à vérifier dans le MCD / Flowchart\) Le diagramme ne définit pas explicitement le rôle Super Admin ni le mécanisme technique de séparation entre les organisations. Les droits globaux, l'import/export Excel et la gestion des organisations doivent être formalisés dans la matrice des permissions.
3.2. Responsable Entreprise
(Web) (Mobile selon mission)
A. Objectif et contexte
Le Responsable Entreprise représente l'entreprise cliente dans PHAOS TRACE.

Il doit pouvoir consulter les informations de son organisation, suivre les produits intégrés, consulter le stock total et vérifier les mouvements effectués par ses collaborateurs.

Il n'a pas vocation à administrer l'ensemble de la plateforme.
B. Parcours utilisateur
Parcours 1 — Accès à l'entreprise
1. Se connecter.
2. Accéder à l'espace de son organisation.
3. Consulter les informations de l'entreprise.
4. Consulter les utilisateurs associés, si son autorisation le permet.
5. Accéder à la consultation du stock total.
Parcours 2 — Consultation du stock
1. Ouvrir la vue Stock.
2. Consulter la quantité totale enregistrée.
3. Rechercher un produit.
4. Ouvrir sa fiche.
5. Consulter les unités physiques associées.
6. Identifier les équipements par numéro de série ou numéro de lot.
7. Consulter leur statut.
Parcours 3 — Consultation des mouvements
1. Ouvrir l'historique.
2. Filtrer par type de mouvement.
3. Rechercher une référence produit, un numéro de série ou un numéro de lot.
4. Ouvrir un mouvement.
5. Consulter son origine, sa destination, sa date et son statut.
6. Consulter les preuves et justificatifs associés, selon les droits.
C. Écrans et interactions
- Espace entreprise.
- Fiche organisation.
- Liste des produits.
- Fiche produit.
- Consultation du stock total.
- Recherche par numéro de série.
- Recherche par numéro de lot.
- Détail d'un mouvement.
- Historique des opérations.
Sur Mobile, la consultation et le scan QR peuvent être proposés si le rôle dispose des permissions correspondantes.
D. Règles UX
- Le Responsable Entreprise ne doit consulter que les données de son organisation, sauf droit transversal explicitement accordé.
- Le stock total doit être calculé à partir des mouvements validés, pas à partir des brouillons.
- Les mouvements en transit doivent être distingués du stock disponible.
- Les quantités reçues doivent être différenciées des quantités expédiées.
- Un mouvement bloqué ne doit pas apparaître comme un mouvement validé.
\(Point à vérifier dans le MCD / Flowchart\) Le MCD ne définit pas précisément les permissions du Responsable Entreprise sur la création des utilisateurs, la validation des mouvements et l'accès aux preuves terrain.
3.3. Responsable Produit / Stock
(Web) (Mobile)
A. Objectif et contexte
C'est le rôle opérationnel central du référencement et du stock.

Le flowchart 01_referencement_import lui attribue explicitement :
- La préparation du fichier Excel standard.
- L'upload sur l'application Web PHAOS.
- Le mapping des champs.
- La correction des erreurs d'import.
- La préparation, l'impression et la pose des étiquettes QR.
Le flowchart 03_reception_transfert_stock lui permet également d'intervenir dans les opérations de réception et de transfert.
B. Parcours utilisateur
Parcours 1 — Référencement d'un produit
1. Accéder au module Produits.
2. Sélectionner Ajouter un produit.
3. Renseigner les caractéristiques :
   - Modèle.
   - Dimensions.
   - Poids.
   - Variante.
4. Enregistrer la fiche produit.
5. Accéder aux équipements associés.
Le modèle de données doit rester fidèle à Produit.

Parcours 2 — Importation initiale
1. Télécharger ou récupérer le fichier Excel standard.
2. Préparer les données.
3. Importer le fichier.
4. Vérifier le mapping :
   - id_produit ;
   - nom_fournisseur ;
   - fournisseur_id ;
   - code_entrepôt_initial ;
   - modèle ;
   - dimensions ;
   - ouverture ;
   - tirage ;
   - poids ;
   - variante ;
   - conformité QC.
5. Envoyer les données au moteur CTRL.
6. Consulter le résultat.
7. Corriger les lignes en erreur.
8. Relancer le contrôle.
9. Finaliser l'import.
Parcours 3 — Génération des QR codes
1. Consulter les équipements créés.
2. Identifier les unités physiques sans QR.
3. Générer les QR codes.
4. Attribuer chaque QR à un équipement.
5. Passer le QR au statut attribué.
6. Imprimer les étiquettes.
7. Poser les étiquettes sur les équipements.
8. Activer les QR.
9. Consulter le statut final.
Les statuts du MCD sont :
- GENERE
- ACTIF
- SUSPENDU
- REMPLACE
- ANNULE
Le flowchart précise également les états Créé et Attribué au cours de la génération.

Parcours 4 — Premier enregistrement en stock
1. Accéder à la fiche d'un équipement.
2. Vérifier son numéro de série.
3. Vérifier son numéro de lot éventuel.
4. Associer l'équipement à un dépôt.
5. Confirmer son référencement.
6. Consulter le stock total de l'entreprise.
Parcours 5 — Création d'un mouvement
1. Accéder à la saisie d'un mouvement sur Mobile.
2. Sélectionner le type :
   - Distribution.
   - Transfert.
   - Expédition.
3. Identifier le ou les équipements.
4. Renseigner les quantités.
5. Renseigner les informations de destination.
6. Ajouter les preuves et justificatifs.
7. Soumettre.
8. Consulter le statut du mouvement.
C. Écrans et composants
Catalogue produits

Liste des références, modèle, variante, dimensions et accès aux fiches.
Gestion QR

Équipements, numéro de série, numéro de lot, statut QR, impression et attribution.
Stock

Quantité totale, équipements, dépôt, statut et disponibilité.
Mouvements Mobile

Scan QR, sélection du type, saisie, pièces jointes et preuves terrain.
D. Règles UX et validations
Contrôle	Comportement attendu
Produit inexistant	Empêcher l'intégration d'un équipement sans référence produit valide
Numéro de série dupliqué	Bloquer l'enregistrement de l'unité
Numéro de lot absent	Autoriser si le contexte ne l'exige pas
QR non actif	Empêcher son utilisation pour un mouvement nécessitant un QR valide
Stock insuffisant	Bloquer l'opération
Quantité invalide	Refuser la soumission
Dépôt inexistant	Empêcher la sélection
Fichier incomplet	Afficher les champs manquants
Mouvement non conforme	Passer par le moteur CTRL


\(Point à vérifier dans le MCD / Flowchart\) Le MCD ne possède pas une entité distincte nommée Stock. Il faut préciser si le stock total est calculé à partir des équipements et des mouvements validés, ou si une table de stock complémentaire existe dans l'architecture technique.
3.4. Les trois profils d'agents terrain
Les agents terrain ont une particularité : ils utilisent principalement le Mobile. Leur interface doit réduire au maximum les saisies manuelles, privilégier le scan QR et permettre l'ajout rapide de preuves.

Les trois profils suivants sont une organisation UX proposée à partir des intervenants réellement identifiés dans les flowcharts.
3.4.1. Agent de collecte et d'enregistrement
(Mobile) (Web non prévu)

Correspondance avec les sources : flowchart 02_moteur_controle_ctrl, acteur « Utilisateur terrain / bureau ».
A. Objectif
Enregistrer une opération sur le terrain, identifier les produits concernés et transmettre les informations nécessaires au moteur CTRL.

Il intervient dans la collecte des informations et des preuves, mais ne dispose pas automatiquement du droit de valider les opérations.
B. Parcours utilisateur
1. Ouvrir l'application Mobile.
2. S'authentifier.
3. Accéder à l'écran de saisie.
4. Identifier le produit ou l'équipement par scan QR ou saisie manuelle.
5. Vérifier les informations récupérées.
6. Renseigner les informations de l'opération.
7. Ajouter les photos justificatives.
8. Ajouter les fichiers nécessaires.
9. Capturer les coordonnées GPS.
10. Vérifier les informations.
11. Soumettre l'enregistrement.
12. Consulter son statut.
Le flowchart prévoit la transition :

Brouillon → Soumis → Contrôle CTRL
C. Écran principal Mobile
L'écran doit contenir :
- Identification du produit.
- Scan QR.
- Numéro de série.
- Numéro de lot.
- Type d'opération autorisé.
- Formulaire de saisie.
- Ajout de photos.
- Ajout de fichiers justificatifs.
- Capture GPS.
- Bouton Enregistrer en brouillon.
- Bouton Soumettre.
D. Règles UX
- Un brouillon ne modifie pas le stock.
- Une soumission déclenche les contrôles CTRL.
- Les doublons doivent être détectés.
- Les dates doivent être cohérentes.
- Les QR déjà utilisés ou invalides doivent être signalés.
- Les pièces justificatives obligatoires doivent être présentes.
- Une anomalie majeure entraîne un blocage.
- Une anomalie mineure entraîne une mise en attente de correction.
Les états sont notamment :
Situation	État affiché
Saisie non envoyée	Brouillon
Envoyée	Soumis
Anomalie mineure	En attente de correction
Anomalie majeure	Bloqué
Conforme	Validé
Refus définitif	Rejeté + motif


\(Point à vérifier dans le MCD / Flowchart\) Le flowchart utilise le terme « Utilisateur terrain / bureau », mais ne définit pas précisément les permissions de ce profil ni les catégories d'opérations qu'il peut enregistrer.
3.4.2. Agent de dépôt et de logistique
(Mobile) (Web non prévu pour l'exécution terrain)

Correspondance avec les sources : flowchart 03_reception_transfert_stock, avec deux intervenants distincts :
- Agent du dépôt d'origine.
- Agent du dépôt destinataire.
Il s'agit ici de deux fonctions opérationnelles d'un même profil UX, et non de deux rôles automatiquement interchangeables.
A. Objectif
Assurer le suivi d'un transfert physique entre deux dépôts.

L'expérience doit permettre de distinguer clairement le départ, le transit et la réception.
B. Parcours A — Agent du dépôt d'origine
1. Se connecter.
2. Ouvrir Transferts.
3. Scanner le QR de l'équipement.
4. Vérifier son identification.
5. Saisir la quantité transférée.
6. Sélectionner le dépôt de destination.
7. Renseigner le motif.
8. Ajouter les photos.
9. Capturer le GPS.
10. Ajouter la fiche de transfert.
11. Soumettre le transfert.
L'interface affiche ensuite le résultat du contrôle CTRL.

Si le QR est valide et le stock disponible :
- Le stock disponible du dépôt d'origine diminue.
- Le produit passe en transit.
- Le QR passe à l'état EN_TRANSIT.
- Le mouvement passe à l'état EN_TRANSIT.
Si le contrôle échoue, le transfert est bloqué.
C. Parcours B — Agent du dépôt destinataire
1. Se connecter.
2. Ouvrir les transferts en transit.
3. Sélectionner le transfert attendu.
4. Scanner les QR à l'arrivée.
5. Renseigner la quantité reçue.
6. Renseigner la date de réception.
7. Identifier le responsable réceptionnaire.
8. Ajouter les photos.
9. Capturer le GPS.
10. Joindre la fiche de réception signée.
11. Soumettre la réception.
D. Décision de conformité
Le système compare la quantité envoyée et la quantité reçue.

Réception conforme

(Oui)
- Incrémentation du stock destination.
- QR : ACTIF / EN_STOCK.
- Produit : conforme / stock disponible.
- Mouvement : transfert terminé.
  Réception non conforme
  (Non)
- Écart détecté.
- Transfert bloqué.
- Quantité bloquée.
- Demande d'ajustement / correction.
- Nouveau passage CTRL et validation humaine.
E. Écrans nécessaires
Écran	Composants
Transferts en attente	Liste des transferts
Nouveau transfert	Scan QR, quantité, destination, motif
Preuves de départ	Photos, GPS, fiche de transfert
Transfert en transit	Référence, origine, destination, statut
Réception	Scan QR, quantité reçue, date, réceptionnaire
Preuves de réception	Photos, GPS, fiche signée
Résultat CTRL	Conforme, écart, blocage
Historique	Transferts effectués et reçus


F. Règles UX
- Un transfert ne peut pas être initié sans stock disponible.
- Le dépôt d'origine et le dépôt destinataire doivent être identifiés.
- Un transfert doit conserver une origine et une destination.
- Le stock en transit n'est disponible dans aucun des deux dépôts.
- La quantité reçue ne doit pas être automatiquement assimilée à la quantité envoyée.
- Les écarts doivent rester visibles.
- Une réception non conforme ne doit pas incrémenter le stock destination.
- La validation humaine doit être conservée dans le suivi de l'opération.
\(Point à vérifier dans le MCD / Flowchart\) Le MCD possède quantiteEnvoyee, quantiteRecue et controleReception, mais ne présente pas explicitement une entité de réception distincte ni un attribut dédié à l'identité du réceptionnaire. Le modèle de preuves doit permettre de conserver les éléments de réception.
3.4.3. Agent de distribution et de livraison
(Mobile) (Web non prévu pour l'exécution terrain)

Correspondance avec les sources :
- Flowchart 04_commande_expedition_livraison : préparation, scan des unités à expédier, transport et livraison.
- Flowchart 06_enregistrement_validation_distribution : Agent de distribution ONG / Agent de projet social.
Ce profil regroupe les interventions de distribution et de livraison, mais les deux parcours doivent rester distincts dans l'application.
A. Objectif
Permettre à l'agent de matérialiser une remise physique ou une livraison, avec identification des équipements et preuves associées.
B. Parcours A — Distribution
Le flowchart 06 identifie deux cas de distribution :
1. Distribution subventionnée (projet / programme).
2. Distribution gratuite (action sociale / ONG).
Le parcours UX est le suivant :
1. Se connecter.
2. Ouvrir Distribution.
3. Choisir le contexte de distribution autorisé.
4. Scanner le QR du produit.
5. Vérifier la validité du QR.
6. Saisir les informations du bénéficiaire.
7. Renseigner les critères d'éligibilité du programme si nécessaire.
8. Renseigner le numéro de lot si applicable.
9. Ajouter la fiche bénéficiaire.
10. Ajouter les photos et justificatifs.
11. Ajouter la signature si requise.
12. Capturer le GPS.
13. Soumettre.
Le moteur CTRL vérifie :
- La validité et l'activité du QR.
- Les critères d'éligibilité.
- La disponibilité du stock.
Si conforme :
- QR : DISTRIBUE.
- Transaction : sortie enregistrée en non-vente.
- Stock : mis à jour.
- Garantie : activée à réception effective par le bénéficiaire, selon le flowchart.
Si non conforme :
- Blocage.
- Demande d'ajustement.
- Nouveau contrôle CTRL.
- Validation humaine avant modification du stock.
C. Parcours B — Expédition et livraison
Le flowchart 04 présente les étapes suivantes :
1. L'agent accède à l'opération d'expédition.
2. Consulte les unités à expédier.
3. Scanne les équipements concernés.
4. Ajoute les preuves de préparation : photos et GPS.
5. Soumet le départ.
6. Le système effectue le contrôle de départ.
7. Si conforme, le statut de l'expédition passe à EN_TRANSIT.
8. Le produit devient indisponible pendant le transit.
9. À destination, l'agent scanne le QR à l'arrivée.
10. Il collecte la signature du bon de livraison.
11. Il ajoute les photos et le GPS.
12. Il soumet les preuves de livraison.
13. Le système effectue le contrôle de livraison.
14. Si conforme, le stock est définitivement décrémenté.
D. Écrans Mobile
Écran	Contenu
Accueil terrain	Accès aux missions autorisées
Sélection opération	Distribution ou expédition
Identification	Scan QR, numéro de série, lot
Distribution	Bénéficiaire, programme, critères
Préparation expédition	Unités, quantités, destination
Preuves départ	Photos, GPS
Livraison	Scan à l'arrivée
Preuves livraison	Signature du bon, photos, GPS
Résultat CTRL	Validation, blocage, motif
Historique	Opérations effectuées


E. Règles UX
- La distribution et l'expédition doivent être deux choix distincts.
- Aucun écran ne doit proposer un troisième canal nommé vente.
- Le QR doit être valide et actif avant une opération nécessitant un scan.
- La distribution doit respecter les critères d'éligibilité définis dans le flowchart.
- L'expédition doit être contrôlée avant le départ.
- La livraison doit être contrôlée avant la décrémentation définitive du stock.
- Les preuves doivent être rattachées à l'opération correspondante.
\(Point à vérifier dans le MCD / Flowchart\) Le MCD contient VenteDistribution avec canalVente : CanalVente, alors que le flowchart 06 distingue les canaux de distribution subventionnée et gratuite. Le modèle doit être clarifié pour que la distribution reste une opération autonome et que la vente ne soit pas introduite comme type de mouvement.
3.5. Ministère
(Web proposé pour consultation) (Mobile : à vérifier)
A. Objectif et contexte
Le Ministère est un acteur institutionnel externe à l'organisation opérationnelle de l'entreprise.

Dans une plateforme de traçabilité, son expérience doit être définie en fonction des informations auxquelles il est autorisé à accéder.

Cependant, ni le MCD fourni ni les sept flowcharts ne définissent explicitement le Ministère comme acteur métier.

Il serait donc incorrect de lui attribuer automatiquement les droits de validation, de modification ou de gestion des mouvements.
B. Parcours UX proposé sous réserve de validation
Parcours de consultation :
1. Se connecter avec un compte institutionnel.
2. Accéder à son espace.
3. Sélectionner une organisation autorisée, si cette fonction est prévue.
4. Rechercher un produit par numéro de série ou numéro de lot.
5. Consulter les informations autorisées.
6. Consulter l'historique des opérations autorisées.
7. Ouvrir les justificatifs accessibles.
C. Écrans proposés
- Connexion institutionnelle.
- Recherche produit / équipement.
- Fiche de traçabilité.
- Historique des mouvements.
- Consultation des preuves autorisées.
D. Restrictions
Le Ministère ne doit pas pouvoir :
- Modifier les caractéristiques des produits.
- Générer ou attribuer des QR codes.
- Modifier les stocks.
- Créer un mouvement.
- Valider une réception.
- Modifier les statuts des équipements.
Ces restrictions sont des propositions de séparation des responsabilités, et non des permissions déjà documentées dans les sources.

\(Point à vérifier dans le MCD / Flowchart\)
- Existe-t-il une entité ou une catégorie de rôle Ministère ?
- Le Ministère consulte-t-il une seule organisation ou plusieurs ?
- Quelles informations de traçabilité peut-il consulter ?
- A-t-il accès aux justificatifs et coordonnées GPS ?
- Son accès est-il Web uniquement ?
En attendant ces réponses, je recommande un accès en consultation seule, sans activation de droits supplémentaires.
3.6. Bailleur
(Web proposé pour consultation) (Mobile : à vérifier)
A. Objectif et contexte
Le Bailleur représente un acteur qui finance ou soutient un projet ou un programme.

Le flowchart 06 fait apparaître la distribution subventionnée dans le cadre d'un projet ou d'un programme. Cela constitue un lien fonctionnel possible avec le Bailleur, mais ne prouve pas qu'il intervient directement dans la plateforme.

Il faut donc distinguer :
- L'agent qui réalise effectivement la distribution.
- L'organisation qui porte le programme.
- Le Bailleur qui pourrait avoir un droit de consultation.
B. Parcours UX proposé sous réserve de validation
1. Se connecter à son espace.
2. Accéder aux informations des programmes autorisés.
3. Rechercher un produit ou un lot.
4. Consulter les équipements associés.
5. Consulter les mouvements de distribution autorisés.
6. Vérifier les informations de réception et les justificatifs accessibles.
7. Consulter l'historique des opérations.
C. Écrans proposés
- Connexion Bailleur.
- Espace de consultation.
- Recherche par numéro de série.
- Recherche par numéro de lot.
- Fiche équipement.
- Historique des distributions.
- Consultation des preuves autorisées.
D. Restrictions
En attendant la définition précise de son rôle, le Bailleur ne doit pas disposer de droits opérationnels sur :
- Le référencement des produits.
- La génération des QR codes.
- L'enregistrement initial du stock.
- La création des mouvements.
- La validation des transferts.
- La modification des statuts.
\(Point à vérifier dans le MCD / Flowchart\)
- Le Bailleur est-il rattaché à une organisation ?
- Dispose-t-il d'un accès limité à un programme ?
- Peut-il consulter les bénéficiaires ou seulement les distributions ?
- Peut-il consulter les preuves terrain ?
- A-t-il besoin d'un accès Mobile ?
4. Spécification UX transversale des 8 fonctionnalités
Cette partie fixe le comportement des écrans indépendamment du rôle. Les permissions déterminent ensuite les actions visibles.
4.1. Gestion des comptes et des accès
(Web)
Écrans
1. Liste des organisations.
2. Liste des utilisateurs.
3. Création d'un utilisateur.
4. Modification d'un utilisateur.
5. Attribution du rôle.
6. Gestion du statut du compte.
Formulaire de création
Champ	Règle UX
Nom	Obligatoire
Email	Obligatoire, format valide
Organisation	Obligatoire pour un utilisateur d'entreprise
Rôle	Sélection parmi les rôles autorisés
Statut	Contrôlé par l'administration


Comportements
- Un email déjà utilisé doit être signalé.
- Un compte inactif ne doit pas pouvoir accéder à l'application.
- Le rôle détermine les fonctionnalités accessibles.
- Le canal d'accès doit également être vérifié.
- Une modification de rôle doit actualiser les autorisations.
- Un utilisateur ne doit pas accéder aux données d'une autre organisation sans permission.
Point architectural important : il faut dissocier le rôle métier du canal autorisé.

Par exemple, le Responsable Produit / Stock peut être autorisé sur Web et Mobile, alors qu'un agent terrain peut être limité au Mobile.

Le contrôle doit se faire côté serveur, et pas uniquement en masquant des boutons dans l'interface.
4.2. Intégration des produits à partir d'une fiche produit
(Web)
Écran 1 — Catalogue
Actions :
- Consulter les produits.
- Rechercher une référence.
- Ajouter un produit.
- Ouvrir une fiche.
- Consulter les équipements associés.
Écran 2 — Fiche produit
Champs issus du MCD :
Champ	Entité
Identifiant produit	Produit
Modèle	Produit
Dimensions	Produit
Poids	Produit
Variante	Produit


Le formulaire doit distinguer les caractéristiques du modèle de celles de chaque unité physique.
Écran 3 — Import Excel
Le flowchart 01 prévoit un mapping des informations suivantes :
- id_produit ;
- nom_fournisseur ;
- fournisseur_id ;
- code_entrepôt_initial ;
- modèle ;
- dimensions ;
- ouverture ;
- tirage ;
- poids ;
- variante ;
- conformité QC.
Le comportement doit suivre trois étapes :
1. Prévisualisation des lignes.
2. Contrôle des données.
3. Validation ou rapport d'erreurs.
Résultat du contrôle d'import

Lignes conformes (À afficher dynamiquement)

Lignes en erreur (À afficher dynamiquement)
Actions
- Consulter les erreurs par ligne.
- Corriger le fichier.
- Réimporter.
- Valider les données conformes.
4.3. Génération des QR codes
(Web) (Scan Mobile)
Écran QR
Chaque QR code doit être associé à un équipement.

Informations affichées :
- Identifiant QR.
- Identifiant équipement.
- Numéro de série.
- Numéro de lot, si applicable.
- Date d'étiquetage.
- Statut QR.
Actions
- Générer.
- Attribuer.
- Consulter.
- Exporter.
- Imprimer.
- Scanner.
- Vérifier la validité.
Cycle de vie UX
Statut	Signification
GENERE	QR créé
ACTIF	QR utilisable
SUSPENDU	QR temporairement indisponible
REMPLACE	QR remplacé
ANNULE	QR inutilisable


Le flowchart précise aussi les étapes intermédiaires :

Créé → Attribué → Actif / Non encore utilisé

L'application doit donc afficher clairement le moment où le QR est seulement généré et celui où il est effectivement attribué à une unité physique.
4.4. Premier enregistrement en stock et stock total
(Web)
Écran — Stock de l'entreprise
Informations à afficher :
- Quantité totale enregistrée.
- Liste des produits.
- Quantité par produit.
- Numéros de série.
- Numéros de lot.
- Dépôt associé.
- Statut des équipements.
- Quantité disponible.
- Quantité en transit, présentée séparément.
Premier enregistrement
Le parcours doit être :
1. Identifier le produit.
2. Identifier l'équipement ou le lot.
3. Vérifier le numéro de série.
4. Identifier le dépôt initial.
5. Enregistrer les unités.
6. Vérifier les QR associés.
7. Actualiser le stock total après validation.
Règle de calcul
Le flowchart CTRL présente la formule :
\[
StockFinal = StockInitial + EntréesValidées - SortiesValidées
\]
Les opérations en brouillon, en attente ou bloquées ne doivent pas modifier le stock final.

Important : un produit en transit n'est pas un produit disponible. Cette distinction doit être visible dans la présentation du stock.
4.5. Premier enregistrement d'un mouvement par Mobile
(Mobile uniquement pour la saisie terrain)
Écran principal
Le formulaire est organisé en cinq sections.

Section 1 — Identification
- Scan QR.
- Numéro de série.
- Numéro de lot.
- Référence produit.
Section 2 — Type de mouvement

Trois choix exclusivement :

Distribution

Remise à un bénéficiaire ou programme.
Transfert

Déplacement entre dépôt d'origine et dépôt destinataire.
Expédition

Préparation, départ et livraison.

Section 3 — Informations de l'opération
- Quantité.
- Date.
- Dépôt d'origine.
- Destination.
- Motif.
- Informations spécifiques à l'opération.
Section 4 — Preuves
- Photo.
- Document.
- Signature.
- GPS.
Section 5 — Soumission
- Enregistrer en brouillon.
- Vérifier.
- Soumettre.
Les champs spécifiques doivent être affichés dynamiquement en fonction du type de mouvement.
4.6. Choix du type de mouvement
La sélection doit intervenir avant la saisie des informations spécifiques.
Critère	Distribution	Transfert	Expédition
Origine	Dépôt source	Dépôt source	Dépôt source
Destination	Bénéficiaire / destination de distribution	Dépôt destinataire	Destination de livraison
Identification QR	Oui	Oui	Oui
Quantité	Oui	Oui	Oui
GPS	Preuve terrain	Départ et réception	Départ et livraison
Photos	Oui	Oui	Oui
Signature	Selon preuve demandée	Fiche de réception signée	Bon de livraison
Contrôle CTRL	Oui	Oui	Oui


Il faut éviter un formulaire universel trop chargé. Le formulaire doit adapter ses champs au type sélectionné.
4.7. Recherche par numéro de série ou numéro de lot
(Web) (Mobile)
Écran de recherche
Deux modes :
- Recherche par numéro de série.
- Recherche par numéro de lot.
Résultat — Numéro de série
L'écran doit afficher :
- Numéro de série.
- Référence produit.
- Modèle.
- Variante.
- Numéro de lot éventuel.
- QR associé.
- Statut de l'équipement.
- Dépôt / localisation connue.
- Date de référencement.
- Historique des mouvements accessibles.
Résultat — Numéro de lot
L'écran doit afficher :
- Numéro de lot.
- Produit concerné.
- Liste des équipements associés.
- Nombre d'unités.
- Statuts des unités.
- Historique des mouvements liés au lot.
Comportements
Situation	Réponse UX
Série trouvée	Afficher la fiche équipement
Lot trouvé	Afficher la fiche lot et ses unités
Aucun résultat	Afficher « Aucun résultat »
QR invalide	Signaler QR invalide
QR suspendu	Afficher le statut et empêcher son utilisation
Plusieurs résultats	Afficher une liste de correspondances


\(Point à vérifier dans le MCD\) Le modèle présente Equipement.numeroLot mais ne contient pas d'entité Lot indépendante. Il faut confirmer si la fiche lot sera une vue calculée à partir des équipements ou si une entité Lot devra être ajoutée.
4.8. Affichage de l'historique
(Web) (Mobile)
Objectif
Permettre de reconstituer le parcours d'un produit ou d'un équipement à partir des opérations enregistrées.
Écran — Historique général
Filtres :
- Date.
- Produit.
- Numéro de série.
- Numéro de lot.
- Type de mouvement.
- Dépôt d'origine.
- Destination.
- Statut du mouvement.
Détail d'un mouvement
Les informations suivantes doivent être consultables :
1. Identifiant du mouvement.
2. Type de mouvement.
3. Date.
4. Quantité envoyée.
5. Quantité reçue.
6. Dépôt d'origine.
7. Dépôt destination.
8. Statut.
9. Lignes de mouvement.
10. Preuves terrain.
11. Documents justificatifs.
Présentation chronologique
1. Référencement
   Création de la fiche produit et de l'équipement.
2. Identification QR
   Génération, attribution et activation.
3. Enregistrement initial en stock
   Association au dépôt initial.
4. Mouvement
   Distribution, transfert ou expédition.
5. Contrôle et réception
   Preuves, validation CTRL et actualisation du stock.
Cette chronologie est une représentation UX du parcours de traçabilité, pas une nouvelle fonctionnalité métier.
Règles
- Un mouvement doit conserver son identifiant.
- L'historique ne doit pas être modifié rétroactivement par une simple modification de fiche.
- Les opérations rejetées doivent rester distinguables des opérations validées.
- Les preuves doivent rester rattachées à leur opération.
- Les droits de consultation doivent respecter l'organisation et le rôle.
- Le statut historique doit être cohérent avec le moteur CTRL.
\(Point à vérifier dans le MCD\) Il n'existe pas d'entité explicite HistoriqueOperation. Le journal peut être constitué des entités existantes, mais il faut définir comment sont conservés les changements de statut successifs et les décisions de validation humaine.
5. Règles transversales du moteur CTRL
Le flowchart 02_moteur_controle_ctrl est particulièrement important pour l'UX : il conditionne la soumission, la validation, les blocages et l'actualisation du stock.
5.1. Parcours de contrôle
1. Soumission

Formulaire + preuves terrain

2. Contrôles automatiques

Doublons, dates, stock négatif, GPS, justificatifs, QR

3. Évaluation du risque

CTRL détermine si l'opération est conforme, mineure ou majeure.

(Conforme)

Effet appliqué au stock et au QR.

(Mineure)

Mise en attente et correction.

(Majeure)

Blocage et contrôle humain.
5.2. Principes UX obligatoires
Situation	Comportement
Doublon	Empêcher la validation
QR déjà utilisé	Signaler et bloquer selon le contexte
GPS manquant	Demander la preuve si obligatoire
Pièce justificative manquante	Mise en attente ou blocage selon le contrôle
Stock négatif	Bloquer
Date incohérente	Signaler
Quantité différente	Contrôle de réception
Anomalie majeure	Blocage
Correction demandée	Réouverture pour correction et nouvelle soumission


5.3. Présentation des statuts
Le statut doit être visible sur les fiches, les formulaires et les listes.

Il faut notamment distinguer :
- PREPARE
- EN_TRANSIT
- RECU
- EN_ANOMALIE
- VALIDE
Ces valeurs correspondent à StatutMouvement dans le MCD.

Il faut également distinguer les statuts de l'équipement :
- DISPONIBLE
- RESERVE
- EN_TRANSIT
- DISTRIBUE
- EN_SAV
- REBUTE
Et ceux du QR :
- GENERE
- ACTIF
- SUSPENDU
- REMPLACE
- ANNULE
Attention : le statut d'un mouvement, celui d'un équipement et celui d'un QR ne doivent jamais être confondus dans l'interface.
6. Synthèse des concordances et écarts avec les sources
Voici le bilan fonctionnel après confrontation des sept flowcharts avec le diagramme de classes.
6.1. Tableau de concordance
Sujet	MCD	Flowcharts	Conclusion UX
Organisation	Organisation	Organisations implicites	Cohérent
Utilisateurs	Utilisateur	Agents et responsables	Partiellement cohérent
Import Excel	Commande, LigneCommande, Produit	Import et mapping Excel	Cohérent dans le processus
Produit	Produit	Référencement	Cohérent
Équipement	Equipement	Unité physique	Cohérent
Numéro de série	Equipement.numeroSerie	Attribution QR	Cohérent
Numéro de lot	Equipement.numeroLot	Lots facultatifs	Cohérent
QR code	QRCode	Génération, attribution, activation	Cohérent
Dépôt	Depot	Origine et destination	Cohérent
Mouvement	MouvementStock	Transfert, distribution, expédition	Partiellement cohérent
Ligne de mouvement	LigneMouvementStock	Détail des unités / lots	Cohérent
Preuves	PreuveTerrain	Photos, GPS, signatures	Cohérent
Justificatifs	DocumentJustificatif	Fichiers et documents	Cohérent
Contrôle CTRL	Statuts et méthodes de contrôle	Contrôle automatique et humain	Partiellement cohérent
Ministère	Non identifié	Non identifié	À vérifier
Bailleur	Non identifié	Non identifié explicitement	À vérifier
Stock total	Pas d'entité Stock	Calcul du stock final	À clarifier


6.2. Écarts importants à traiter
Écart 1 — Les trois types de mouvements
Les flowcharts contiennent des processus supplémentaires de vente et des termes commerciaux.

Pour la présente UX, il faut maintenir une séparation stricte :

(Périmètre actif)

Distribution

Transfert

Expédition
(Hors périmètre UX)

Vente directe, vente revendeur, vente à crédit et choix de canal de vente.

Le flowchart de vente ne doit donc pas servir à construire le menu de sélection des mouvements.
Écart 2 — Entité VenteDistribution
Le MCD contient VenteDistribution, avec :
- idVente ;
- canalVente ;
- dateVente ;
- montantPayé ;
- enregistrerVente() ;
- genererEcheancier().
Cependant, le flowchart de distribution prévoit une distribution subventionnée ou gratuite.

Recommandation : vérifier si VenteDistribution est destinée à représenter une opération de distribution, ou si elle doit être séparée des opérations de vente. Il ne faut pas utiliser automatiquement cette entité comme base des trois types de mouvements.
Écart 3 — Stock calculé et stock physique
Le MCD possède les dépôts, équipements et mouvements, mais pas d'entité Stock explicite.

Le flowchart présente une formule de stock final et des états de disponibilité.

Il faut donc formaliser :
- Le stock initial.
- Les entrées validées.
- Les sorties validées.
- Les quantités en transit.
- Les quantités bloquées.
- Les quantités disponibles.
Cette clarification est essentielle pour que l'UX affiche les mêmes chiffres sur le Web et le Mobile.
Écart 4 — Validation humaine
Le flowchart CTRL prévoit un superviseur / responsable de stock qui analyse les anomalies et décide :
- Correction demandée.
- Rejet définitif.
- Validation après correction.
Le MCD possède StatutMouvement, mais ne matérialise pas explicitement la décision du superviseur, son identité et son motif.

Recommandation : prévoir la traçabilité de la décision humaine, sans nécessairement créer une nouvelle fonctionnalité visible indépendante.
Écart 5 — Rôles terrain
Les flowcharts font apparaître plusieurs intervenants, mais le MCD ne présente pas les rôles détaillés.

Il faut formaliser les profils suivants dans le système de permissions :
- Agent de collecte et d'enregistrement.
- Agent de dépôt d'origine.
- Agent de dépôt destinataire.
- Agent de distribution / livraison.
Les deux fonctions dépôt peuvent être réunies sous un même profil avec des permissions opérationnelles différentes, si cela correspond à votre organisation.
Écart 6 — Ministère et Bailleur
Aucun de ces acteurs n'apparaît explicitement dans le MCD ou les flowcharts.

Il faut décider si ces comptes sont :
- Rattachés à une organisation spécifique.
- Des utilisateurs externes.
- Des utilisateurs de consultation.
- Limités à certains programmes ou certaines entreprises.
Il ne faut pas leur donner de droits de validation par défaut.
7. Points à vérifier avant le développement UX/UI
Voici les décisions fonctionnelles qui méritent d'être verrouillées avant de produire toutes les maquettes.

Checklist de validation fonctionnelle (/ validés)
8. Recommandation finale : organisation UX de PHAOS TRACE
Je recommande de structurer l'application autour de trois espaces complémentaires plutôt que de créer une application différente pour chaque utilisateur.

ESPACE WEB — Administration et gestion

Super Admin, Responsable Entreprise, Responsable Produit / Stock et utilisateurs institutionnels autorisés.
- Gestion des comptes et accès.
- Catalogue produits.
- Import Excel.
- Gestion QR.
- Enregistrement initial du stock.
- Consultation du stock total.
- Recherche.
- Historique.
ESPACE MOBILE — Opérations terrain

Agents terrain et responsables autorisés.
- Scan QR.
- Identification série / lot.
- Saisie des mouvements.
- Distribution.
- Transfert.
- Expédition.
- Photos et fichiers.
- GPS et signatures.
- Consultation des statuts et de l'historique autorisé.
MOTEUR COMMUN — Contrôle et cohérence

Fonctionnement transversal Web / Mobile.
- Vérification des données.
- Contrôle des doublons.
- Contrôle des QR.
- Contrôle des quantités.
- Contrôle des preuves.
- Gestion des anomalies.
- Validation humaine.
- Actualisation du stock.
Mon avis d'architecte fonctionnel
Il y a un point que je considère particulièrement important pour PHAOS TRACE : ne pas concevoir l'application comme un simple logiciel de gestion de stock avec un scanner QR ajouté.

Le cœur de l'expérience doit être le parcours de traçabilité d'un équipement :

Référencement → Identification → Enregistrement initial → Mouvement → Contrôle → Réception / Distribution / Livraison → Historique.

Le Web doit permettre de structurer et de contrôler les données. Le Mobile doit permettre de matérialiser les opérations physiques et leurs preuves. Le moteur CTRL doit garantir que les informations saisies deviennent des données métier cohérentes avant toute modification du stock.

Enfin, je recommande de verrouiller en premier la matrice des permissions et les règles de mouvement avant de concevoir les maquettes haute fidélité. Cela évitera de développer des écrans dont les actions ne correspondent pas aux droits réels des utilisateurs.

Étape suivante recommandée : transformer cette spécification en un véritable document de conception écran par écran (Web et Mobile), avec les champs exacts, les boutons, les états visuels, les messages d'erreur et les transitions entre écrans, prêt à servir de référence pour Figma et le développement Antigravity.