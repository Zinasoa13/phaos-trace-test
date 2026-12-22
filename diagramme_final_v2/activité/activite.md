# Diagrammes d'activité — Fonctionnalités clés (v2)

Ce document présente **un diagramme d'activité pour chaque diagramme de cas d'utilisation** de [usecase_v3.md](../../diagramme_final/usecase/usecase_v3.md) : fonctionnalités 1, 2, 3, 4.1, 4.2 et 5. Le déroulement de chaque diagramme est établi uniquement à partir de ce qui est codé dans `apps/api/src/modules` (services, contrôles, événements) et dans les applications `apps/web` et `apps/mobile`.

## Sommaire

1. [Génération des QR codes (plateforme web)](#1-génération-des-qr-codes-plateforme-web)
2. [Enregistrement des mouvements de produit (application mobile)](#2-enregistrement-des-mouvements-de-produit-application-mobile)
3. [Gestion des anomalies et alertes (plateforme web)](#3-gestion-des-anomalies-et-alertes-plateforme-web)
4. [Consultation des produits et historiques](#4-consultation-des-produits-et-historiques)
   - [4.1 Plateforme web](#41-plateforme-web)
   - [4.2 Application mobile](#42-application-mobile)
5. [Tableau de bord et cartographie (plateforme web)](#5-tableau-de-bord-et-cartographie-plateforme-web)

## Conventions

- Notation UML : **nœud initial** (disque plein), **actions** (rectangles arrondis), **décisions / fusions** (losanges), **barres de synchronisation** (`fork` / `end fork`) pour les traitements parallèles, **nœud final** (cible) pour chaque fin de flux, y compris les fins anticipées sur erreur.
- Thème `vp.puml` (Visual Paradigm), comme les diagrammes de séquence ; `linetype ortho` et texte centré conservés, avec un espacement modéré pour garder des diagrammes verticaux compacts.
- Chaque diagramme respecte le support de son cas d'utilisation : « plateforme web » ou « application mobile ».
- Les libellés de décision reprennent les contrôles réellement présents dans le code (par exemple stock, statut du QR, quota de la région).

---

## 1. Génération des QR codes (plateforme web)

Prévisualisation en mémoire, génération transactionnelle du lot, puis contrôle des doublons, blocage avec alerte, régénération ou export PDF.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam linetype ortho
skinparam nodesep 40
skinparam ranksep 40
skinparam defaultTextAlignment center

title Fonctionnalité 1 : Génération des QR codes (plateforme web)

start
:Saisir les numéros de série du lot;
:Prévisualiser le lot\n(payload signé HMAC, sans écriture);
if (Référence de lot valide, numéros uniques\net aucun QR déjà existant ?) then (oui)
  :Afficher l'aperçu du lot;
  :Valider la génération;
  :Charger les produits par numéro de série;
  :Signaler les numéros de série inconnus;
  repeat
    :Générer le payload HMAC et l'image PNG;
    :Sauvegarder l'image (url_image);
  repeat while (Autre produit connu ?) is (oui) not (non)
  :Enregistrer les QR en base\n(une transaction, statut non attribué);
  switch (Action sur les QR ?)
  case (Vérifier les doublons)
    :Contrôler les QR sélectionnés;
    :Afficher sains, doublons, anomalies;
  case (Bloquer)
    :Passer le QR au statut bloqué;
    :Ajouter le motif et fixer le score de risque à 1;
    :Déclencher une alerte DOUBLON_QR;
  case (Régénérer)
    :Bloquer l'ancien QR;
    :Générer et enregistrer le nouveau QR;
    :Passer l'alerte au statut en cours;
  case (Exporter)
    :Générer la planche d'étiquettes en PDF;
  endswitch
else (non)
  :Afficher l'erreur (400 ou 409);
  stop
endif
stop

@enduml
```

---

## 2. Enregistrement des mouvements de produit (application mobile)

Vente, distribution ou opération SAV saisie sur le terrain avec GPS et photos ; chaque mouvement met à jour le stock et émet un événement.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam linetype ortho
skinparam nodesep 40
skinparam ranksep 40
skinparam defaultTextAlignment center

title Fonctionnalité 2 : Enregistrement des mouvements de produit (application mobile)

start
:Choisir le type de mouvement;
:Capturer le GPS et les photos;
:Envoyer le mouvement au serveur;
switch (Type de mouvement ?)
case (Vente)
  :Résoudre les produits et calculer le total;
  :Enregistrer la vente et ses lignes\n(une transaction);
  :Passer le produit et le QR à distribué;
  if (Facture de paiement fournie ?) then (non)
    :Enregistrer l'anomalie MANQUE_PREUVE_FACTURE;
  endif
  :Enregistrer les photos comme preuves;
  :Émettre l'événement vente validée;
  :Synchroniser avec Dolibarr (non bloquant);
case (Distribution)
  :Contrôler le produit en stock, le QR actif,\nle projet et le ménage;
  if (Contrôles et quota de la région respectés ?) then (non)
    :Rejeter la distribution (erreur 400, 404 ou 409);
    stop
  endif
  :Enregistrer la distribution et les preuves\n(une transaction);
  :Passer le produit et le QR à distribué;
  :Décrémenter le stock de l'entrepôt;
  if (Stock négatif ?) then (oui)
    :Enregistrer l'anomalie STOCK_NEGATIF;
  endif
  :Synchroniser avec Dolibarr;
case (Retour)
  :Enregistrer le retour et les preuves;
  :Incrémenter le stock de l'entrepôt;
  :Remettre le produit en stock et le QR à actif;
case (Rebut)
  :Enregistrer le rebut et les preuves;
  :Décrémenter le stock de l'entrepôt;
  :Marquer le produit réformé et bloquer le QR;
case (Remplacement)
  if (Produit sous garantie ?) then (non)
    :Exiger le prix du remplacement;
  endif
  :Enregistrer le remplacement;
  :Passer le nouveau produit et son QR à distribué;
  :Décrémenter le stock de l'entrepôt;
endswitch
:Émettre l'événement stock.mouvement;
:Confirmer le mouvement à l'application;
stop

@enduml
```

---

## 3. Gestion des anomalies et alertes (plateforme web)

Détection d'une anomalie, définition de la gravité et du score de risque, génération de l'alerte, puis consultation et traitement.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam linetype ortho
skinparam nodesep 40
skinparam ranksep 40
skinparam defaultTextAlignment center

title Fonctionnalité 3 : Gestion des anomalies et alertes (plateforme web)

start
:Détecter une anomalie dans un service métier;
if (Alerte DOUBLON_QR déjà ouverte\nou en cours pour ce QR ?) then (oui)
  :Réutiliser l'alerte existante;
  stop
else (non)
endif
:Définir la gravité\n(critique, élevée ou moyenne);
:Déduire la couleur et le score de risque;
:Enregistrer l'alerte au statut ouverte;
fork
  :Journaliser dans l'audit;
fork again
  :Émettre l'alerte en temps réel (WebSocket);
fork again
  :Émettre l'événement anomalie.detectee;
end fork
:Consulter et filtrer les alertes\n(statut, couleur);
:Consulter le détail d'une anomalie;
if (Utilisateur Superadmin ?) then (oui)
  if (Action choisie ?) then (changer le statut)
    :Choisir le statut\n(ouverte, en cours, résolue);
    if (Statut résolue ?) then (oui)
      :Enregistrer la date de résolution;
    endif
  else (traiter)
    :Passer l'alerte au statut traitée;
  endif
  :Émettre la mise à jour (WebSocket et événement);
endif
stop

@enduml
```

---

## 4. Consultation des produits et historiques

### 4.1 Plateforme web

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam linetype ortho
skinparam nodesep 40
skinparam ranksep 40
skinparam defaultTextAlignment center

title Fonctionnalité 4.1 : Consultation des produits et historiques (plateforme web)

start
:Ouvrir une page de consultation;
:Vérifier le rôle de l'utilisateur;
switch (Consultation choisie ?)
case (Traçabilité d'un produit)
  :Saisir le numéro de série;
  :Charger le produit et ses mouvements;
case (Historique des mouvements)
  :Appliquer le périmètre de l'utilisateur;
  :Filtrer et paginer le journal;
  if (Export demandé ?) then (oui)
    :Exporter l'historique en CSV;
  endif
case (Vérification des mouvements)
  :Lister les mouvements\navec statut et anomalies;
  if (Détail demandé ?) then (oui)
    :Afficher le détail du mouvement;
  endif
case (Galerie des preuves photos)
  if (Utilisateur Superadmin ?) then (non)
    :Refuser l'accès;
    stop
  endif
  :Lister les photos selon les filtres;
  if (Fichier demandé ?) then (oui)
    :Afficher l'image;
  endif
endswitch
:Afficher le résultat;
stop

@enduml
```

### 4.2 Application mobile

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam linetype ortho
skinparam nodesep 40
skinparam ranksep 40
skinparam defaultTextAlignment center

title Fonctionnalité 4.2 : Consultation des produits (application mobile)

start
:Saisir un numéro de série ou scanner le QR;
:Rechercher le produit;
if (Produit trouvé ?) then (oui)
  :Sélectionner le produit;
  :Charger la fiche locale et la situation du produit;
  if (Produit synchronisé avec Dolibarr ?) then (oui)
    :Récupérer la fiche Dolibarr (avec cache);
  else (non)
    :Utiliser la fiche locale seule;
  endif
  :Afficher la fiche du produit;
  if (Historique demandé ?) then (oui)
    :Charger les mouvements du produit;
    :Afficher l'historique;
  endif
else (non)
  :Afficher « aucun résultat »;
  stop
endif
stop

@enduml
```

---

## 5. Tableau de bord et cartographie (plateforme web)

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam linetype ortho
skinparam nodesep 40
skinparam ranksep 40
skinparam defaultTextAlignment center

title Fonctionnalité 5 : Tableau de bord et cartographie (plateforme web)

start
:Ouvrir le tableau de bord;
:Vérifier le rôle de l'utilisateur;
switch (Rôle ?)
case (Superadmin)
  fork
    :Construire la vue entreprise;
  fork again
    :Construire la vue institutionnelle;
  end fork
case (Responsable entreprise)
  :Calculer stock, ventes du mois, chiffre d'affaires,\ndistributions, QR actifs et taux d'atteinte;
case (Ministère)
  :Calculer projets actifs, quota, distributions réalisées,\nreste à distribuer et taux d'avancement;
endswitch
:Afficher les indicateurs (KPI);
if (Consulter la cartographie ?) then (oui)
  if (Filtrer par région ?) then (oui)
    :Choisir la région;
  endif
  :Positionner les mouvements\n(GPS mobile ou, à défaut, région);
endif
if (Consulter le rapport unifié ?) then (oui)
  :Générer le rapport;
  if (Export demandé ?) then (oui)
    :Exporter (CSV, XLSX ou PDF);
  endif
endif
stop

@enduml
```
