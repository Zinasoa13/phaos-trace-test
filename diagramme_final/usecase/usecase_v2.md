# Diagrammes de cas d'utilisation — Modules essentiels (MVP)

Ce document présente les diagrammes de cas d'utilisation des 4 modules essentiels du noyau central de **PHAOS TRACE**. Ils forment la chaîne complète de valeur du projet :

**identifier (QR) → enregistrer les mouvements de produit → tracer (consultation / historique) → piloter (KPI / carte)**

Les modules annexes (gestion des comptes, sessions, abonnements, organisations, retours, rebuts et SAV) viennent compléter cet ensemble mais s'appuient sur ce noyau.

## Sommaire

1. [Génération et activation des QR codes](#1-génération-et-activation-des-qr-codes)
2. [Enregistrement des mouvements de produit](#2-enregistrement-des-mouvements-de-produit)
   - [2.1 Mouvements logistiques et contrôle (inventaire, transferts, expédition et livraison)](#21-mouvements-logistiques-et-contrôle)
   - [2.2 Mouvements de sortie finale (ventes et distributions)](#22-mouvements-de-sortie-finale)
3. [Consultation des produits, lots et historiques](#3-consultation-des-produits-lots-et-historiques)
4. [Tableau de bord, KPI et cartographie](#4-tableau-de-bord-kpi-et-cartographie)

## Conventions de mise en page

- Acteurs humains à gauche, systèmes externes (Dolibarr API) à droite, cas d'utilisation à l'intérieur du rectangle du système.
- Le « Système PHAOS » est représenté par la frontière du système (le `rectangle`), pas par un acteur.
- Les cas d'utilisation principaux sont empilés verticalement ; les cas inclus ou étendus se placent à leur droite, près de leur cas parent.
- Directives utilisées : `left to right direction`, `skinparam linetype ortho` (lignes strictement droites, à angles droits, aucune courbe), `skinparam nodesep 110` et `skinparam ranksep 160` (grands espacements pour éviter toute superposition de lignes ou de libellés), liens invisibles `-[hidden]left->` pour l'ordre vertical et `rectangle` imbriqués pour regrouper les cas par processus métier.
- Le module 2 regroupe l'ensemble des mouvements de produit en deux diagrammes (2.1 et 2.2) pour rester compact et lisible : les mouvements logistiques internes/acheminement et les mouvements de sortie finale vers les clients ou ménages bénéficiaires.

---

## 1. Génération et activation des QR codes

Assure l'identification unique de chaque produit : génération, contrôle des doublons, impression / export PDF et activation en masse, avec blocage ou régénération en cas d'anomalie. C'est le socle technique de la traçabilité produit.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 1 : Génération et activation des QR codes
left to right direction
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center

actor "Superadmin" as SA
actor "Dolibarr API" as DOL

rectangle "Génération et activation des QR codes" {
  usecase "Prévisualiser un lot" as UC_Prev
  usecase "Régénérer un QR" as UC_Regen
  usecase "Lister les QR" as UC_Liste
  usecase "Activer en masse" as UC_Activer
  usecase "Imprimer les étiquettes" as UC_Print
  usecase "Générer les QR" as UC_Gen
  usecase "Stocker le code QR" as UC_Stock
  usecase "Vérifier les doublons" as UC_Doublon
  usecase "Bloquer un QR" as UC_Bloquer
  usecase "Générer une alerte" as UC_Alerte
  usecase "Synchroniser la fiche sans QR" as UC_Sync
  usecase "Exporter en PDF" as UC_Pdf
}

' Ordre vertical (de haut en bas)
UC_Prev -[hidden]left-> UC_Regen
UC_Regen -[hidden]left-> UC_Liste
UC_Liste -[hidden]left-> UC_Activer
UC_Activer -[hidden]left-> UC_Print
UC_Doublon -[hidden]down-> DOL

SA -- UC_Prev
SA -- UC_Regen
SA -- UC_Liste
SA -- UC_Activer
SA -- UC_Print
SA -- UC_Alerte

UC_Prev ..> UC_Gen : <<include>>
UC_Regen ..> UC_Gen : <<include>>
UC_Gen ..> UC_Stock : <<include>>
UC_Stock ..> UC_Doublon : <<include>>
UC_Bloquer ..> UC_Doublon : <<extend>>
UC_Bloquer ..> UC_Alerte : <<include>>
UC_Activer ..> UC_Sync : <<include>>
UC_Print ..> UC_Pdf : <<include>>
UC_Sync -- DOL

@enduml
```

---

## 2. Enregistrement des mouvements de produit

Centralise l'ensemble des flux physiques de produits avec preuves terrain (photos, GPS, horodatage), contrôle des écarts/anomalies, mise à jour des stocks et synchronisation avec Dolibarr.

### 2.1 Mouvements logistiques et contrôle

Regroupe l'inventaire initial / réception, les transferts entre entrepôts ainsi que la gestion, l'expédition et la livraison des commandes.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 2 (1/2) : Mouvements logistiques et contrôle (inventaire, transferts, livraison)
left to right direction
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center

actor "Responsable produits / stock" as RESP
actor "Agent entreprise / PHAOS" as AG
actor "Superadmin" as SA
actor "Dolibarr API" as DOL

rectangle "Mouvements logistiques et contrôle" {
  rectangle "Inventaire et réception" as GRP_INV {
    usecase "Effectuer le comptage physique" as UC_Compt
    usecase "Soumettre l'inventaire / la réception" as UC_Soum
    usecase "Consulter les produits préparés" as UC_Prep
    usecase "Calculer le score de risque" as UC_Score
    usecase "Valider l'inventaire (vert / orange / rouge)" as UC_InvValid
    usecase "Traiter et clôturer l'anomalie d'inventaire" as UC_InvAno
    usecase "Créer / synchroniser produit et stock entrant" as UC_StockIn
  }
  rectangle "Transferts entre entrepôts" as GRP_TR {
    usecase "Sélectionner entrepôts et produits" as UC_TSel
    usecase "Déclarer le départ et passer en transit" as UC_TDep
    usecase "Déclarer la réception et scanner" as UC_TRecep
    usecase "Comparer quantités et déclarer l'écart" as UC_TEcart
    usecase "Valider ou arbitrer le transfert" as UC_TArbitre
    usecase "Ajuster les stocks\n(source diminue, destination augmente)" as UC_TAjuste
  }
  rectangle "Commandes, expédition et livraison" as GRP_CMD {
    usecase "Synchroniser et réserver les commandes" as UC_CSync
    usecase "Démarrer l'expédition" as UC_EStart
    usecase "Confirmer la livraison et générer le BL" as UC_ELivr
    usecase "Comparer quantités, valider ou arbitrer" as UC_EArbitre
    usecase "Diminuer définitivement le stock" as UC_EStock
  }
  usecase "Ajouter les preuves terrain\n(photos, GPS, horodatage)" as UC_Preuves
  usecase "Contrôler les champs et anomalies" as UC_Ctrl
}

' Ordre vertical (de haut en bas)
UC_Compt -[hidden]left-> UC_Soum
UC_Soum -[hidden]left-> UC_TSel
UC_TSel -[hidden]left-> UC_TDep
UC_TDep -[hidden]left-> UC_TRecep
UC_TRecep -[hidden]left-> UC_CSync
UC_CSync -[hidden]left-> UC_EStart
UC_EStart -[hidden]left-> UC_ELivr
UC_StockIn -[hidden]down-> DOL

' Maintenir les cas sources dans la colonne de l'acteur
RESP -[hidden]down-> UC_Ctrl

' Acteurs
RESP -- UC_Compt
RESP -- UC_Soum
AG -- UC_TSel
AG -- UC_TDep
AG -- UC_TRecep
AG -- UC_EStart
AG -- UC_ELivr
SA -- UC_InvValid
SA -- UC_InvAno
SA -- UC_TEcart
SA -- UC_TArbitre
SA -- UC_CSync
SA -- UC_EArbitre

UC_StockIn -- DOL
UC_CSync -- DOL
UC_EStock -- DOL

' Relations
UC_Compt ..> UC_Prep : <<include>>
UC_Compt ..> UC_Soum : <<include>>
UC_Soum ..> UC_Preuves : <<include>>
UC_Soum ..> UC_Ctrl : <<include>>
UC_Ctrl ..> UC_Score : <<include>>
UC_InvValid ..> UC_StockIn : <<include>>
UC_InvAno ..> UC_StockIn : <<include>>

UC_TDep ..> UC_Preuves : <<include>>
UC_TRecep ..> UC_TEcart : <<extend>>
UC_TArbitre ..> UC_TAjuste : <<include>>
UC_TAjuste ..> UC_StockIn : <<extend>>

UC_EStart ..> UC_Preuves : <<include>>
UC_ELivr ..> UC_Preuves : <<include>>
UC_EArbitre ..> UC_EStock : <<include>>

@enduml
```

### 2.2 Mouvements de sortie finale

Regroupe l'enregistrement des ventes et des distributions (gratuites ou subventionnées) vers les clients ou ménages bénéficiaires.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 2 (2/2) : Mouvements de sortie finale (ventes et distributions)
left to right direction
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center

actor "Revendeur" as REV
actor "Distributeur" as DIST
actor "Dolibarr API" as DOL

rectangle "Mouvements de sortie finale" {
  rectangle "Enregistrement des ventes" as GRP_VTE {
    usecase "Saisir la vente et ajouter les produits" as UC_V1
    usecase "Renseigner le paiement et calculer le montant" as UC_V4
    usecase "Valider la vente" as UC_V6
    usecase "Créer la facture" as UC_V9
  }
  rectangle "Distribution gratuite ou subventionnée" as GRP_DIS {
    usecase "Choisir le canal et sélectionner produit/ménage" as UC_D1
    usecase "Renseigner projet et localisation" as UC_D4
    usecase "Valider la distribution" as UC_D7
    usecase "Gérer prix / paiement selon canal\n(subventionné ou gratuit)" as UC_D9
  }
  usecase "Ajouter les preuves et capturer le GPS" as UC_PGps
  usecase "Mettre à jour / diminuer le stock" as UC_StockMaj
  usecase "Changer le statut du produit\n(vendu / distribué)" as UC_StatutProd
  usecase "Synchroniser Dolibarr" as UC_SyncDol
}

' Ordre vertical (de haut en bas)
UC_V1 -[hidden]left-> UC_V4
UC_V4 -[hidden]left-> UC_V6
UC_V6 -[hidden]left-> UC_D1
UC_D1 -[hidden]left-> UC_D4
UC_D4 -[hidden]left-> UC_D7
UC_SyncDol -[hidden]down-> DOL

' Maintenir les cas sources dans la colonne de l'acteur
DIST -[hidden]down-> UC_D9

' Acteurs
REV -- UC_V1
REV -- UC_V4
REV -- UC_V6
DIST -- UC_D1
DIST -- UC_D4
DIST -- UC_D7

UC_V9 -- DOL
UC_SyncDol -- DOL

' Relations
UC_V6 ..> UC_PGps : <<include>>
UC_V6 ..> UC_V9 : <<include>>
UC_V6 ..> UC_StockMaj : <<include>>
UC_V6 ..> UC_StatutProd : <<include>>

UC_D9 ..> UC_D1 : <<extend>>
UC_D7 ..> UC_PGps : <<include>>
UC_D7 ..> UC_StockMaj : <<include>>
UC_D7 ..> UC_StatutProd : <<include>>
UC_D7 ..> UC_SyncDol : <<include>>

@enduml
```

---

## 3. Consultation des produits, lots et historiques

Permet de retrouver rapidement un produit ou un lot (par saisie ou scan QR) pour consulter sa fiche, son statut, son historique de mouvements, son stock, son QR et sa localisation / cartographie. Le système vérifie les données locales et Dolibarr.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 3 : Consultation des produits, lots et historiques
left to right direction
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center

actor "Superadmin" as SA
actor "Responsable entreprise" as ENT
actor "Agent terrain" as AG
actor "Dolibarr API" as DOL

rectangle "Consultation des produits, lots et historiques" {
  usecase "Rechercher par numéro de série" as UC_Serie
  usecase "Rechercher par lot" as UC_Lot
  usecase "Scanner un QR" as UC_Scan
  usecase "Vérifier l'existence\n(données locales et Dolibarr)" as UC_Verif
  usecase "Afficher la fiche produit" as UC_Fiche
  usecase "Afficher les statuts" as UC_Statut
  usecase "Afficher l'historique des mouvements" as UC_Histo
  usecase "Afficher le stock et le QR" as UC_Stock
  usecase "Afficher la localisation / cartographie" as UC_Loc
}

' Ordre vertical (de haut en bas)
UC_Serie -[hidden]left-> UC_Lot
UC_Lot -[hidden]left-> UC_Scan
UC_Statut -[hidden]left-> UC_Histo
UC_Histo -[hidden]left-> UC_Stock
UC_Stock -[hidden]left-> UC_Loc
UC_Fiche -[hidden]down-> DOL

SA -- UC_Serie
SA -- UC_Lot
ENT -- UC_Serie
ENT -- UC_Scan
AG -- UC_Scan
UC_Verif -- DOL

UC_Serie ..> UC_Verif : <<include>>
UC_Lot ..> UC_Verif : <<include>>
UC_Scan ..> UC_Verif : <<include>>
UC_Verif ..> UC_Fiche : <<include>>
UC_Statut ..> UC_Fiche : <<extend>>
UC_Histo ..> UC_Fiche : <<extend>>
UC_Stock ..> UC_Fiche : <<extend>>
UC_Loc ..> UC_Fiche : <<extend>>

@enduml
```

---

## 4. Tableau de bord, KPI et cartographie

Consolide les indicateurs clés, mouvements, anomalies, stocks, ventes, distributions et zones géographiques pour le Superadmin, les responsables d'entreprise, les bailleurs et les ministères. Offre la vision globale nécessaire au pilotage du projet.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 4 : Tableau de bord, KPI et cartographie
left to right direction
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center

actor "Superadmin" as SA
actor "Responsable entreprise" as ENT
actor "Bailleur / Ministère" as INST
actor "Dolibarr API" as DOL

rectangle "Tableau de bord, KPI et cartographie" {
  rectangle "Pilotage Superadmin" as GRP_SA {
    usecase "Comparer les entreprises" as UC_Compare
    usecase "Suivre les anomalies" as UC_Ano
    usecase "Afficher les courbes mensuelles" as UC_Courbes
    usecase "Afficher les barres d'activité" as UC_Barres
  }
  rectangle "Suivi entreprise" as GRP_ENT {
    usecase "Afficher les cartes" as UC_Cartes
    usecase "Suivre les stocks" as UC_Stocks
    usecase "Afficher les points de vente" as UC_PdV
  }
  rectangle "Suivi bailleur et ministère" as GRP_INST {
    usecase "Afficher les régions couvertes" as UC_Regions
    usecase "Filtrer les interventions" as UC_Filtre
    usecase "Afficher les distributions" as UC_Distrib
  }
  usecase "Calculer les KPI" as UC_Kpi
  usecase "Exporter les données" as UC_Export
}

' Ordre vertical (de haut en bas)
UC_Compare -[hidden]left-> UC_Ano
UC_Ano -[hidden]left-> UC_Courbes
UC_Courbes -[hidden]left-> UC_Barres
UC_Barres -[hidden]left-> UC_Cartes
UC_Cartes -[hidden]left-> UC_Stocks
UC_Stocks -[hidden]left-> UC_PdV
UC_PdV -[hidden]left-> UC_Regions
UC_Regions -[hidden]left-> UC_Filtre
UC_Filtre -[hidden]left-> UC_Distrib
UC_Export -[hidden]down-> DOL

SA -- UC_Kpi
SA -- UC_Compare
SA -- UC_Ano
SA -- UC_Courbes
SA -- UC_Barres
ENT -- UC_Cartes
ENT -- UC_Stocks
ENT -- UC_PdV
INST -- UC_Regions
INST -- UC_Filtre
INST -- UC_Distrib
UC_Kpi -- DOL

UC_Export ..> UC_Kpi : <<extend>>
UC_Cartes ..> UC_Kpi : <<include>>
UC_Courbes ..> UC_Kpi : <<include>>
UC_Barres ..> UC_Kpi : <<include>>
UC_Compare ..> UC_Kpi : <<include>>

@enduml
```