Les utilisateurs :
- superadmin - travaille sur plateforme web
- responsable entreprise - web et mobile
- responsable produit /stock - mobile
- bailleur/ministère - web
- agent terrain (revendeurs, PHAOS/distributeurs, entreprise) - mobile

Les acteurs :
- utilisateurs
- SYSTEME PHAOS
- Dolibarr API

Indicateurs :
-> flow simple continue
=> flow en parallèle
^ si
^^ sinon
* étapes
| ou

Debut :
1. Gestion compte/acces/rôles:
* Création compte :
Superadmin -> créer compte pour chaque user (responsable entreprise, bailleur/ministère) -> Dolibarr API gère les champs automatiquement avec fonctionnalité TIERS/CLIENTS -> enregistrement en base de données Dolibarr et *génération mot de passe

N.B : agent terrain et produits/stock doivent être géré par SYSTEME phaos

* Génération mot de passe :
SYSTEME -> à chaque création de compte -> SYSTEME vérifie s'y a pas de champs qui manquent -> cliquer bouton créer -> modal de confirmation apparaît avec mot de passe généré par SYSTEME + hashage (JWT + bcrypt) -> Superadmin copie le mot de passe

* Connexion :
Utilisateurs -> Se connecte avec username et mdp -> SYSTEME vérifie mot de passe saisie et dans la base de données -> validaiton par le SYSTEME -> redirection automatique vers page selon accès

* Abonnement :
Les utilisateurs là ou l'abonnement s'applique : Responsable entreprise, Baileur, ministère
A chaque compte créé par le Superadmin qui appartient à ces rôles -> le statut d'abonnement sera activé avec statut 'Actif' -> SYSTEME calcule automatiquement combien de poucentage de l'abonnement reste-t-il pour le compte pendant un mois en comptant 1er jours la date de création du compte (ce pourcentage est visible uniquement dans la section ABONNEMENT dans le tableau de bord de l'admin) et du côté des clients, ^si l'abonnement de leur compte est encore actif -> il aura toujours acces aux infos de son dashboard (pour le bailleur et le mnistère) et le scan ou la recherche de numéro de série effectué polur cnsulter le fiche produit par le responsable entreprise via mobile + consultation points de vente dans la cartograhie dans le dashboard du responsable entreprise ^^ sinon -> son interface sera bloqué

Comment réactiver l'abonnement d'un compte?
Superadmin dans la section ABONNEMENT clique sur bouton 'Activer' -> le compte redevient actif avec statut 'actif'


2. Produits et STOCK :
* Import et inventaire initiale :
Superadmin -> (importe les données excell => enregistrement de l'historique d'uploads par le SYSTEME) -> (mapping/transformation des données en tableau par le SYSTEME => référencement automatique numéro de série + numéro de lot par le SYSTEME) -> *contrôle automatique par SYSTEME -> revalidation tableau (possibilité de modifier une ligne) par Superadmin -> sauvegarde locale du tableau par le SYSTEME -> *génération qrcodes -> *validation inventaire initiale physique
-- Exemples données de produit:
- id_produit
- Référence unique (numéro de série) - combinaison de l'id de l'entreprise et le id_produit
- Référence numéro de lot (en groupe) - combinaison de l'id de lot + numéro de série [ce qui ont le même caractéristiques sont regroupés dans un seul lot]
- Catégorie
- Moyen Modèle
- Entreprise
- Combustible
- Charbon de bois
- Matériau
- Argile cuite avec coque métallique
- Prix indicatif
- Masse
- Rendement
- Économie combustible
- Chambre combustion
- Épaisseur insert
- Épaisseur coque
- Hauteur pose marmite
- Dimensions
- Durée de vie
- Statut de conformité
- unités

* Génération qrcodes :
SYSTEME -> sauvegarde locale du tableau par le SYSTEME -> génération automatique de chaque qrcodes 'image' et 'code' apres sauvegarde par le SYSTEME (via api de générateur de qr code) se basant sur le numéro de série -> enregistrement automatique des qrcodes dans la base de données avec les produits par le SYSTEME (Stockage du QR 'code' lié au produit local) -> (affichage de la liste des qr codes générés auto avec les produits en charge dans la section qrcodes par le SYSTEME avec statut 'non-attribué' => envoi fiche produit seulement (sans qrcodes) vers Dolibarr via API) c'est à dire que Dolibarr récupère les champs + valeurs de chaque produit (sans qrcode) -> imprimer le chaque qrcodes en cliquant sur bouton IMPRIMER -> export pdf des images de qrcodes -> *attribution et activation qrcodes

* Attribution et activation qrcodes :
WEB : (activation en masse)
Superadmin -> clique sur un bouton activer dans la section qrcodes -> (SYSTEME vérifie automatiquement chaque statut du qrcode si 'non-attribué' => SYSTEME vérifie automatiquement chaque 'code' du qrcode s'il y a pas de doublons ^ oui, bloquer ce qrcode par le SYSTEME-> changement de statut qrcode 'bloqué' -> notification d'alertes dans la section alerte par SYSTEME : dans la liste des alertes, il y a le type d'alerte avec l'état 'grave' et coloration rouge -> Superadmin clique sur regénérer qrcode pour ce produit seulement -> *génération qrcode -> *attribution et activation ^^ non, changement de statut qrcode 'activé' par le SYSTEME) -> initialisation statut produit 'en stock/disponible'

N.B : séparer la base de données là où est stocké le qrcode des produits à celui de Dolibarr, on ne stocke pas le qrcodes dans Dolibarr mais dans SYSTEME

* Validation inventaire :
Mobile :
Responsable produits/stocks -> saisie formulaire inventaire (réception) + ajout de preuves (photos + lieu entrepôt + reponsable_nom + contact) -> contrôle de champ par SYSTEME selon contraintes -> SYSTEME reçoit le formulaire et envoie notification -> SYSTEME getall des réponses des champs dans le formulaire qu'on peut voir dans section INVENTAIRE -> on peut voir l'historique des inventaires -> *contrôle automatique par SYSTEME

* Contrôle automatique par SYSTEME :
SYSTEME -> (vérifie doublons => stock/quantité négatif => écart entre stock => référence inconnue => qr déjà utilisé => incohérence de date => pièce jointe manquante => géolocalisation absente) -> calcul auto scoring de risque (conforme -> vert 'validé', anomalie mineure -> orange -> enregistrement et mise en attente, anomalie majeure -> rouge -> bloqué -> enregistrement dans section alerte) -> bouton Traiter -> une fois réglé/traité, enregistrement historique horodatée -> changement statut anomalie 'réglé'

* Consulter fiche produit dans section Produits:
Superadmin -> rechercher le produit à partir du numéro de série | via scan par mobile -> SYSTEME vérifie si le produit existe bel et bien dans Dolibarr via API et dans la base de données du SYSTEME lui même ^ oui, GET le fiche produit venant de Dolibarr qui a ce numéro de série recherché ou qui a ce qrcode scanné attribué à lui -> SYSTEME récupère le fiche produit de Dolibarr et affiche ce fiche

Responsable Entreprise -> recherche le numéro de série d'un produit / scan qr code -> affichage du fiche produit avec tout le statut du mouvement + cartographie point de vente + bénéficiaire

------------ ENREGISTREMENT MOUVEMENT PRODUIT
3. Commande :
* Commande :
Superadmin -> choix du canal (commande) -> saisie formulaire de commande déjà validée (fournit par Dolibarr) -> Dolibarr reçoit le formulaire -> Dolibarr traite (read) et enregistre -> génération de bon de commande par Dolibarr-> statut commande 'validée' Dolibarr-> statut produit et qrcode 'réservé' Dolibarr-> *Expédition
-- Exemple statut commande :
1 (Validée), 2 (Expédition en cours), 3 (Délivrée)

* Expédition :
Par mobile :
Agent terrain 'PHAOS' -> choix du canal (expédition) -> 2 options : Début expédition (création expédition), Livraison
^ Début d'expédition -> photos (soit upload soit caméra) + localisation gps auto récupéré par SYSTEME avec api de géolocalisation -> validation auto du SYSTEME -> envoi de cette action vers Dolibarr via API -> traitement de dolibarr -> changement statut commande 'en cours d'expédition' -> changement statut stock 'numbre d'unités en transit' action déclenchée venant de Dolibarr et c'est le SYSTEME qui affiche le changement -> *livraison

^^ Livraison -> photos (soit upload soit caméra) + localisation gps auto récupéré par SYSTEME avec api de géolocalisation -> validation auto du SYSTEME -> envoi de cette action vers Dolibarr via API -> traitement de dolibarr -> changement statut commande 'délivrée' -> (génération bon de livraison par Dolibarr => mise en brouillon de la quantité diminuée du stock) -> Superadmin vérifie manuellement la quantité de stock livrée dans le bon de livraison et celui du brouillon (automatiquement mis en brouillon par le SYSTEME) ^ si cohérent-> cliquer sur valider -> /0 anomalies donc diminution auto du stock par Dolibarr ^^ si non-cohérent -> création nouvelle anomalie (écart de stock) par Superadmin -> *contrôle automatique par SYSTEME -> historiser l'anomalie dans l'alerte ^ si traitée -> cliquer sur bouton traiter -> diminution auto du stock par Dolibarr ^^ non traitée -> action bloqué -> statut expédition 'bloqué' changé par le SYSTEME

4. Vente :
Agent terrain 'REVENDEUR'-> saisie formulaire (fournit par le SYSTEME) en mentionnant bien sur le prix de vente -> upload ou prendre photo + ajout de preuves par 'Revendeur' -> 'Revendeur' clique sur valider -> récupération auto de la localisation par le SYSTEME -> horodatage et historique de l'enregistrement dans la section Vente -> diminution de stock par Dolibarr -> statut qr code et produit 'vendu' -> création facture par Dolibarr apres changement statut de paiement 'payée' -> toujours historisé et surtout afficher le statut dans le fiche produit fournit par Dolibarr, ces informations sont automatiquement synchronisées vers dolibarr pour que Dolibarr puisse intégrer ces infos dans sa fiche produit
-- Exemple de données d'enregistrement de vente :
- client
- produits
- référence numéro de série
- montant et calcul auto total paiement
- date et terminal
- statut paiement - automatiquement payé dès que le Revendeur clique sur 'Valider'
- moyen de paiement

* Paiement :
Agent terrain 'REVENDEUR' dans le formulaire d'enregistrement de vente -> choisit entre 2 boutons 'Payé' ou 'A recouvrir' ^ si payé -> changer le statut paiement 'payé' ^^ non payé -> rester en 'à recouvrir' -> *Suivi paiement -> une fois payé -> cliquer sur bouton TERMINE -> changement statut 'payé' par le SYSTEME

* Suivi Paiement :
Agent terrain 'REVENDEUR' dans la section paiement dans le mobile, il voit à l'intérieur les listes de paiement encore à recouvrir et il voi

5. Distribution :
Agent terrain 'distributeur' -> choix du canal (distribution gratuite) -> saisie formulaire (fournit par SYSTEME) -> upload ou prendre photo + ajout de preuves par 'Distributeur' -> 'Distributeur' clique sur valider -> récupération auto de la localisation par le SYSTEME -> horodatage et historique de l'enregistrement dans la section Distribution -> diminution de stock par SYSTEME -> statut qr code et produit 'distribué'
-- Exemple de données pour enregistrement Distribution gratuite :
- modèle de produit / type
- numéro de série
- Bénéficiaires (Ménages) : nom, contact, combien sont-ils dans leur famille
- Projet
- nom_projet / type_projet
- Responsable de financement
- Responsable distributeur
- Région / commune / district

Agent terrain 'distributeur' -> choix du canal (distribution subventionnée) -> saisie formulaire (fournit par SYSTEME) -> upload ou prendre photo + ajout de preuves par 'Distributeur' -> 'Distributeur' clique sur valider -> récupération auto de la localisation par le SYSTEME -> horodatage et historique de l'enregistrement dans la section Distribution -> diminution de stock par SYSTEME -> statut qr code et produit 'distribué' -> statut paiement changé 'payé'
-- Exemple de données pour enregistrement Distribution gratuite :
- modèle de produit / type
- numéro de série
- Bénéficiaire (Ménages) : nom, contact, combien sont-ils dans leur famille
- Projet / programme
- nom_projet / type_projet
- Responsable de financement
- Responsable distributeur
- Région / commune / district
- Prix
- Statut paiement

Bailleur/Ministère -> suivi à partir d'une cartographie + filtré par région ou district + suivi intervention + KPIS tous dans un dashboard

6. Transfert :
Début de transfert : Agent terrain 'entreprise' -> photos (soit upload soit caméra) + localisation gps auto récupéré par SYSTEME avec api de géolocalisation -> validation auto du SYSTEME -> changement statut produit/stock 'en cours de transfert' -> changement  stock 'nombre d'unités en transit' c'est le SYSTEME qui affiche le changement -> *Réception

Réception : Agent terrain 'entreprise' -> saisie formulaire par Agent terrain -> ajout photos (soit upload soit caméra) + localisation gps auto récupéré par SYSTEME avec api de géolocalisation -> validation auto du SYSTEME -> mise en brouillon de la quantité diminuée du stock -> Superadmin vérifie manuellement la quantité de stock reçu et celui du brouillon (automatiquement mis en brouillon par le SYSTEME) ^ si cohérent-> cliquer sur valider -> /0 anomalies donc diminution auto du stock venant de l'entrepôt de départ et stock augmenté venant de l'entrepôt de destination par SYSTEME ^^ si non-cohérent -> création nouvelle anomalie (écart de stock) par Superadmin -> *contrôle automatique par SYSTEME -> historiser l'anomalie dans l'alerte ^ si traitée -> cliquer sur bouton traiter -> diminution auto du stock par venant de l'entrepôt de départ et stock augmenté venant de l'entrepôt de destination par le SYSTEME ^^ non traitée -> action bloqué -> statut expédition 'bloqué' changé par le SYSTEME

--------ENREGISTREMENT MOUVEMENT PRODUIT/STOCK SAV

7. Retour :
Au niveau du transfert, vente, distribution.
Agent terrain 'PHAOS/Distributeur et REVENDEUR' -> choix du canal (retour) -> saisie formulaire (fournit par SYSTEME) -> upload ou prendre photo + ajout de preuves par 'PHAOS/Distributeur et REVENDEUR' -> 'PHAOS/Distributeur et REVENDEUR' clique sur valider -> récupération auto de la localisation par le SYSTEME -> horodatage et historique de l'enregistrement dans la section Retour -> calcul stock avec entrée en stock par SYSTEME> statut qr code et produit 'En stock'

8. Rebut :
Au niveau du transfert, vente, distribution.
Agent terrain 'PHAOS/Distributeur' -> choix du canal (rebut) -> saisie formulaire (fournit par SYSTEME) -> upload ou prendre photo + ajout de preuves par 'PHAOS/Distributeur' -> 'PHAOS/Distributeur' clique sur valider -> récupération auto de la localisation par le SYSTEME -> horodatage et historique de l'enregistrement dans la section Rebut -> calcul stock diminué en stock par SYSTEME> statut qr code et produit 'Rebuté' et blocage auto du qrcode et de ce produit

9. Garantie avec SAV : Suivi d'usage après distribution
Activation de la garantie (1 mois) dès l'enregistrement de réception du produit chez le bénéficiaire par l'Agent terrain dans le cadre de la distribution / ventes :
SYSTEME affiche le poucentage de la garantie de chaque produit dans la section 'GARANTIE' du SuperAdmin en mode liste + statut produit 'Sous-garantie'.

Agent terrain 'PHAOS/Distributeur' -> Choix du canal (Suivi d'usage) -> Saisit du formulaire fournit par SYSTEME (dans le formulaire à part les champs, il y a dropdown qui contient : casse, mauvaises pratiques d'usage, jamais utilisé, utilisé régulièrement/partiellement
, défaut de fabrication, Incidents d'inadaptation aux habitudes culinaires/Incompatibilité avec les ustensiles : Marmites locales) -> 'PHAOS/Distributeur' clique sur valider -> récupération auto de la localisation par le SYSTEME -> horodatage et historique de l'enregistrement dans la section Suivi d'usage -> Superadmin vérifie la garantie -> *Retour || *Rebut
--Exemple formulaire Suivi d'usage :
- Ménage bénéficiaire (liste déroulante) : id_ménage - nom_ménage AUTOMATIQUEMENT enregistré en base de données par le SYSTEME à chaque enregistrement de mouvement
- bouton cliquable - Sensibilisation réalisée
- Sélection de 2 choix : Utilisation et Incident, ^Si Utilisation apparition d'un dropdown avec : mauvaises pratiques d'usage, jamais utilisé, utilisé régulièrement/partiellement, ^Si Incident apparition d'un dropdown avec : casse, défaut de fabrication, Incidents d'inadaptation aux habitudes culinaires/Incompatibilité avec les ustensiles : Marmites locales, Poignée déserrée, Allumage difficile
- Rating satisfaction client jusqu'à 5 : étoiles



--- KPIS affiché dans chaque taleau de bord
SYSTEME -> récupère automatiquement et instantanément les informations à chaque changement de statut | diminution de stock | calcul et scoring anomalies | enregistrement de chaque mouvement -> affichage des résultats obtenus au front via dashboard et chart
1. Superadmin :
* KPI Cards : comptage automatique par le SYSTEME
Le nombre total de : Entreprises suivies, Modèles de foyers, QR générés, QR imprimés, QR attribués, Stocks, Distributions enregistrées, Réceptions confirmées, Expéditions faits, Ménages bénéficiaires (lié à la distribution simple et subventionnée), Régions couvertes, Points de vente actifs, Anomalies, Anomalies traités, Retours, Rebuts

* Cartographie : Localisation des points de vente

* Line chart : évolution vente/distribution/commandes effectuées/Livraisons par mois

* Barchart (horizontal) : Entonnoir consolidé
- Statut qr code : Attribués, activés, vendus/distribués/transférés, bloqués

* Barchart (vertical) : Production, étiquetage et ventes par entreprise

* Tableau : Comparaison des performances pour chaque entreprises
- Entreprise
- Phase 'active / très active / en progression /retards de distribution / phase de démarrage'
- Étiquetés
- Ventes






* Les charts :


--- OBJECTIF 30/11 :
- Import Produits

- Gestion de compte et accès

- Intégration de produits à partir d'une fiche produit

- Génération de QR codes

- Premier enregistrement en stock et affichage du stock total de l'entreprise

- Premier enregistrement de mouvement via formulaire + uploads fichier, photos (distribution, transfert, expédition) - par mobile

- Choix du type de mouvement (vente, distribution, transfert, expédition)

- Recherche par numéro de série d'un produit ou numéro de lot

- Affichage de l'historique