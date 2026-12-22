# Diagrammes de séquence simplifiés — Modules essentiels

Version synthétique des cinq cas d'utilisation de [usecase_v2.md](../usecase/usecase_v2.md). Chaque diagramme conserve les acteurs, les systèmes impliqués et les étapes métier déterminantes.

## 1. Génération et activation des QR codes

Génération et stockage des QR, contrôle des doublons, activation, impression et synchronisation des fiches produit sans QR vers Dolibarr.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam defaultTextAlignment center

title Module 1 : Génération et activation des QR codes

actor "Superadmin" as SA
participant "Système PHAOS" as SYS
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

SA -> SYS : Générer les QR d'un lot
SYS -> DB : Enregistrer chaque QR et son produit associé
SYS --> SA : Afficher les QR générés
SYS -> DOL : Synchroniser les fiches produit sans QR

opt Impression
  SA -> SYS : Demander les étiquettes PDF
  SYS --> SA : Fournir le PDF
end

SA -> SYS : Activer le lot
SYS -> DB : Vérifier les doublons
alt Aucun doublon
  SYS -> DB : Activer les QR et mettre les produits en stock
  SYS --> SA : Confirmer l'activation
else Doublon détecté
  SYS -> DB : Bloquer le QR et créer une alerte
  SYS --> SA : Signaler l'anomalie
  SA -> SYS : Demander la régénération du QR
  SYS -> DB : Enregistrer le nouveau QR
  SYS --> SA : Confirmer la régénération
end
@enduml
```

## 2.1 Mouvements logistiques et contrôle

Vue synthétique des parcours inventaire/réception, transfert et commande-expédition. Les anomalies bloquent l'ajustement du stock jusqu'à leur traitement.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam defaultTextAlignment center

title Module 2 (1/2) : Mouvements logistiques et contrôle

actor "Responsable produits / stock" as RESP
actor "Agent entreprise / PHAOS" as AG
actor "Superadmin" as SA
participant "Système PHAOS" as SYS
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

alt Inventaire ou réception
  RESP -> SYS : Soumettre comptage et preuves
  SYS -> DB : Enregistrer le contrôle sans modifier le stock
  SYS --> SA : Présenter le résultat et le score
  alt Contrôle conforme
    SA -> SYS : Valider
    SYS -> DB : Enregistrer le produit et augmenter le stock entrant
    SYS -> DOL : Synchroniser la fiche produit
  else Écart à traiter
    SA -> SYS : Mettre en attente puis traiter l'anomalie
    SYS -> DB : Clôturer l'anomalie et appliquer le stock entrant
    SYS -> DOL : Synchroniser la fiche produit
  else Écart grave
    SYS -> DB : Créer une alerte rouge et bloquer l'opération
    SA -> SYS : Traiter l'alerte
    SYS -> DB : Appliquer le mouvement validé
  end
else Transfert entre entrepôts
  AG -> SYS : Déclarer le départ avec preuves
  SYS -> DB : Enregistrer le transfert et les unités en transit
  AG -> SYS : Déclarer la réception
  SYS -> SYS : Comparer les quantités reçues et expédiées
  SYS --> SA : Présenter le résultat
  alt Quantités conformes
    SA -> SYS : Valider le transfert
    SYS -> DB : Diminuer le stock source et augmenter le stock destination
  else Écart
    SA -> SYS : Régulariser ou bloquer le transfert
    SYS -> DB : Clôturer l'anomalie et ajuster les stocks, ou bloquer le mouvement
  end
else Commande, expédition et livraison
  SA -> SYS : Synchroniser une commande validée
  SYS -> DOL : Lire la commande
  DOL --> SYS : Retourner la commande
  SYS -> DB : Enregistrer la commande et réserver les produits
  AG -> SYS : Déclarer départ et livraison avec preuves
  SYS -> DOL : Transmettre les étapes d'expédition
  DOL --> SYS : Retourner le bon de livraison et la quantité brouillon
  SYS --> SA : Présenter les quantités à rapprocher
  alt Rapprochement conforme
    SA -> SYS : Valider la livraison
    SYS -> DOL : Confirmer le mouvement de stock
  else Écart de livraison
    SA -> SYS : Traiter l'anomalie ou bloquer l'expédition
    SYS -> DOL : Appliquer le stock si l'anomalie est traitée
  end
end
@enduml
```

## 2.2 Mouvements de sortie finale

Les ventes sont marquées payées après validation. Pour une distribution, seul le canal subventionné requiert un prix; le canal gratuit a un paiement non applicable.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam defaultTextAlignment center

title Module 2 (2/2) : Mouvements de sortie finale

actor "Revendeur" as REV
actor "Distributeur" as DIST
participant "Système PHAOS" as SYS
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

alt Vente
  REV -> SYS : Soumettre produits, paiement et preuves
  SYS -> SYS : Valider la vente et marquer le paiement payé
  SYS -> DB : Enregistrer la vente et le statut vendu
  SYS -> DOL : Synchroniser la vente et créer la facture
  DOL --> SYS : Confirmer facture et mise à jour du stock
  SYS --> REV : Confirmer la vente
else Distribution
  DIST -> SYS : Soumettre produit, ménage, projet et preuves
  alt Canal subventionné
    DIST -> SYS : Saisir le prix
  else Canal gratuit
    SYS -> SYS : Paiement non applicable, sans prix
  end
  DIST -> SYS : Valider la distribution
  SYS -> SYS : Enregistrer GPS et marquer payé si subventionné
  SYS -> DB : Enregistrer la distribution et diminuer le stock
  SYS -> DOL : Synchroniser la distribution
  SYS --> DIST : Confirmer la distribution
end
@enduml
```

## 3. Consultation des produits, lots et historiques

Recherche par numéro de série, lot ou scan QR; PHAOS vérifie ses données et Dolibarr, puis affiche la fiche et ses informations de suivi.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam defaultTextAlignment center

title Module 3 : Consultation des produits, lots et historiques

actor "Utilisateur autorisé" as U
participant "Système PHAOS" as SYS
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

U -> SYS : Rechercher par série/lot ou scanner un QR
SYS -> DB : Trouver le produit et ses mouvements
DB --> SYS : Retourner la fiche locale et l'historique
SYS -> DOL : Vérifier la fiche produit
DOL --> SYS : Retourner les données disponibles
SYS --> U : Afficher fiche, statuts, stock et historique
opt Localisation disponible
  SYS -> DB : Charger les coordonnées
  DB --> SYS : Retourner la localisation
  SYS --> U : Afficher la carte
end
@enduml
```

## 4. Tableau de bord, KPI et cartographie

PHAOS filtre les données selon le rôle, calcule les indicateurs demandés et affiche les graphiques et la cartographie correspondants.

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam defaultTextAlignment center

title Module 4 : Tableau de bord, KPI et cartographie

actor "Superadmin / Responsable entreprise / Bailleur / Ministère" as U
participant "Système PHAOS" as SYS
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

U -> SYS : Demander le tableau de bord avec filtres
SYS -> SYS : Vérifier le rôle et le périmètre d'accès
SYS -> DB : Charger stocks, mouvements, bénéficiaires et anomalies
DB --> SYS : Retourner les données PHAOS
opt Données Dolibarr nécessaires
  SYS -> DOL : Lire commandes ou stocks synchronisés
  DOL --> SYS : Retourner les données
end
SYS -> SYS : Calculer les KPI et préparer graphiques et carte
SYS --> U : Afficher le tableau de bord
@enduml
```