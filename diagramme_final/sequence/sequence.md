# Diagrammes de séquence — Modules essentiels (MVP)

Ce document présente un diagramme de séquence PlantUML pour chacun des cinq diagrammes de cas d'utilisation décrits dans [usecase_v2.md](../usecase/usecase_v2.md). Les interactions distinguent les acteurs, l'API PHAOS, les services métier, la base de données et Dolibarr lorsqu'il intervient.

Les services de mouvement et de reporting sont des lifelines de modélisation qui regroupent les responsabilités du scénario; le reporting est décrit par le cas d'utilisation, sans contrôleur de tableau de bord dédié identifié dans les modules API.

## 1. Génération et activation des QR codes

Le Superadmin prépare ou génère un lot de QR. PHAOS produit les codes et images, les stocke, vérifie les doublons avant activation et permet l'impression. En cas d'anomalie, le QR est bloqué et peut être régénéré. Les fiches produit synchronisées vers Dolibarr n'incluent pas les QR.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 1 : Génération et activation des QR codes
skinparam defaultTextAlignment center

actor "Superadmin" as SA
participant "API PHAOS" as API
participant "Service QR" as QR
participant "Stockage QR" as FILES
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

SA -> API : Prévisualiser ou générer un lot
API -> QR : Valider les numéros de série
QR -> DB : Charger les produits concernés
DB --> QR : Retourner les produits
loop Pour chaque produit
  QR -> QR : Générer le contenu signé et l'image QR
  QR -> FILES : Enregistrer l'image
  FILES --> QR : Retourner l'URL de l'image
  QR -> DB : Enregistrer le QR non attribué lié au produit
end
DB --> QR : Confirmer l'enregistrement du lot
QR --> API : Retourner les QR générés
API --> SA : Afficher la liste des QR

opt Synchronisation des fiches produit
  API -> DOL : Envoyer les fiches produit sans QR
  DOL --> API : Confirmer la synchronisation
end

opt Impression des étiquettes
  SA -> API : Demander l'export PDF du lot
  API -> QR : Générer la planche d'étiquettes
  QR -> DB : Charger QR et produits du lot
  DB --> QR : Retourner codes et références
  QR -> FILES : Lire les images QR
  FILES --> QR : Retourner les images
  QR --> API : Retourner le PDF
  API --> SA : Télécharger le PDF
end

SA -> API : Activer le lot de QR
API -> QR : Vérifier les doublons et statuts
QR -> DB : Lire les QR à activer
DB --> QR : Retourner les enregistrements
alt Aucun doublon
  QR -> DB : Activer les QR et passer les produits en stock
  DB --> QR : Confirmer la transaction
  QR --> API : Activation réussie
  API --> SA : Confirmer l'activation en masse
else Doublon détecté
  QR -> DB : Bloquer le QR et créer une alerte rouge
  DB --> QR : Confirmer le blocage
  QR --> API : Retourner l'anomalie
  API --> SA : Signaler le QR bloqué
  SA -> API : Demander la régénération du QR
  API -> QR : Régénérer pour le produit concerné
  QR -> FILES : Enregistrer la nouvelle image
  FILES --> QR : Retourner l'URL de l'image
  QR -> DB : Remplacer le QR et enregistrer le nouveau code
  DB --> QR : Confirmer la régénération
  QR --> API : Retourner le nouveau QR
  API --> SA : Confirmer la régénération
end
@enduml
```

## 2.1 Mouvements logistiques et contrôle

Le diagramme regroupe les parcours inventaire/réception, transfert entre entrepôts, et commande/expédition/livraison. Les preuves terrain sont enregistrées avec les mouvements. Aucun stock n'est ajusté tant qu'une anomalie en attente n'a pas été traitée.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 2 (1/2) : Mouvements logistiques et contrôle
skinparam defaultTextAlignment center

actor "Responsable produits / stock" as RESP
actor "Agent entreprise / PHAOS" as AG
actor "Superadmin" as SA
participant "API PHAOS" as API
participant "Service de mouvement" as SVC
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

alt Inventaire initial ou réception
  RESP -> API : Consulter les produits préparés et entrepôts
  API -> DB : Charger brouillon, produits et entrepôts
  DB --> API : Retourner les données
  API --> RESP : Afficher les données attendues
  RESP -> API : Soumettre comptage, entrepôt et pièces justificatives
  API -> SVC : Valider les champs et preuves
  SVC -> DB : Enregistrer le contrôle sans mouvement de stock
  SVC -> SVC : Contrôler les références, quantités et écarts
  SVC -> SVC : Calculer le score de risque
  SVC -> DB : Enregistrer le résultat du contrôle
  SVC --> SA : Notifier le contrôle et son score
  alt Conforme (vert)
    SA -> API : Valider l'inventaire
    API -> SVC : Appliquer la réception
    SVC -> DB : Créer ou valider les produits et augmenter le stock entrant
    SVC -> DOL : Synchroniser les fiches produit sans QR
    DOL --> SVC : Confirmer la synchronisation
  else Écart moyen (orange)
    SA -> API : Cliquer « MISE EN ATTENTE »
    API -> SVC : Conserver le contrôle en anomalie
    SVC -> DB : Enregistrer anomalie, sans créer le produit ni modifier le stock
    SA -> API : Cliquer « TRAITER » après vérification
    API -> SVC : Clôturer et appliquer la réception
    SVC -> DB : Clôturer l'anomalie et augmenter le stock entrant
    SVC -> DOL : Synchroniser la fiche produit
    DOL --> SVC : Confirmer la synchronisation
  else Écart important (rouge)
    SVC -> DB : Créer une alerte rouge et bloquer l'opération
    SVC --> SA : Notifier l'alerte
    SA -> API : Cliquer « TRAITER » après vérification
    API -> SVC : Résoudre l'anomalie
    SVC -> DB : Clôturer l'alerte et appliquer le mouvement validé
    SVC -> DOL : Synchroniser la fiche produit si nécessaire
    DOL --> SVC : Confirmer la synchronisation
  end
else Transfert entre entrepôts
  AG -> API : Sélectionner entrepôts et produits
  API -> DB : Vérifier disponibilité et éligibilité
  DB --> API : Retourner les produits disponibles
  AG -> API : Déclarer le départ avec photos
  API -> SVC : Valider départ et coordonnées GPS
  SVC -> DB : Enregistrer le transfert et les unités en transit
  SVC --> AG : Confirmer le départ
  AG -> API : Déclarer réception et scanner les produits
  API -> SVC : Valider réception, photos et coordonnées GPS
  SVC -> DB : Enregistrer réception en brouillon
  SVC -> SVC : Comparer quantités expédiées et reçues
  SVC --> SA : Présenter les quantités et l'écart
  alt Quantités conformes
    SA -> API : Valider le transfert
    API -> SVC : Finaliser le transfert
    SVC -> DB : Diminuer le stock source
    SVC -> DB : Augmenter le stock destination et clôturer le transfert
  else Écart détecté
    SA -> API : Déclarer l'anomalie
    API -> SVC : Enregistrer l'écart
    SVC -> DB : Créer l'alerte et maintenir le mouvement en attente
    alt Anomalie régularisée
      SA -> API : Traiter et régulariser
      API -> SVC : Appliquer la régularisation
      SVC -> DB : Clôturer l'alerte
      SVC -> DB : Diminuer le stock source et augmenter le stock destination
    else Transfert bloqué
      SA -> API : Bloquer le transfert
      API -> SVC : Verrouiller le transfert en litige
      SVC -> DB : Bloquer les produits et maintenir l'alerte
    end
  end
  SVC --> AG : Retourner le statut du transfert
else Commande, expédition et livraison
  SA -> API : Consulter les commandes validées
  API -> DOL : Lire les commandes et leurs lignes
  DOL --> API : Retourner les commandes validées
  SA -> API : Synchroniser la commande sélectionnée
  API -> DB : Enregistrer commande et lignes réservées
  DB --> API : Confirmer la réservation
  AG -> API : Déclarer le départ d'expédition avec photos
  API -> SVC : Valider départ, GPS et horodatage
  SVC -> DOL : Transmettre le début d'expédition
  DOL --> SVC : Confirmer le statut en transit
  SVC -> DB : Enregistrer expédition et transit
  AG -> API : Déclarer la livraison avec preuves
  API -> SVC : Valider livraison, GPS et horodatage
  SVC -> DOL : Transmettre la livraison
  DOL -> DOL : Créer le bon de livraison et la quantité brouillon
  DOL --> SVC : Retourner bon et quantité à rapprocher
  SVC --> SA : Présenter quantité livrée et quantité brouillon
  alt Quantités cohérentes
    SA -> API : Valider le rapprochement
    API -> DOL : Valider le bon de livraison
    DOL --> API : Confirmer la diminution du stock
  else Écart de livraison
    SA -> API : Déclarer et arbitrer l'anomalie
    API -> SVC : Enregistrer l'anomalie
    SVC -> DB : Créer l'alerte d'écart de livraison
    alt Anomalie traitée
      SA -> API : Traiter l'expédition
      API -> DOL : Valider le mouvement de stock
      DOL --> API : Confirmer la mise à jour
      API -> DB : Clôturer l'alerte
    else Expédition bloquée
      SA -> API : Bloquer l'expédition
      API -> DB : Enregistrer le blocage et verrouiller les produits
    end
  end
end
@enduml
```

## 2.2 Mouvements de sortie finale

Le diagramme regroupe les ventes et les distributions. Une vente validée est automatiquement payée, sans parcours de recouvrement. Le prix est demandé seulement pour une distribution subventionnée; le paiement d'une distribution gratuite est non applicable.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 2 (2/2) : Mouvements de sortie finale
skinparam defaultTextAlignment center

actor "Revendeur" as REV
actor "Distributeur" as DIST
participant "API PHAOS" as API
participant "Service de mouvement" as SVC
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

alt Vente
  REV -> API : Saisir produits, prix et moyen de paiement
  API -> DB : Vérifier les produits et leur disponibilité
  DB --> API : Retourner les produits
  REV -> API : Ajouter les preuves et valider le formulaire
  API -> SVC : Valider la vente
  SVC -> SVC : Capturer GPS et horodater
  SVC -> SVC : Calculer le total et marquer le paiement payé
  SVC -> DB : Enregistrer la vente et son historique
  SVC -> DOL : Synchroniser la vente et demander la facture
  DOL -> DOL : Créer la facture et mettre à jour le stock
  DOL --> SVC : Confirmer facture et mouvement de stock
  SVC -> DB : Enregistrer le statut vendu du produit et du QR
  SVC --> API : Confirmer la vente
  API --> REV : Afficher la confirmation
else Distribution gratuite ou subventionnée
  DIST -> API : Choisir le canal
  DIST -> API : Sélectionner produit, ménage et projet
  DIST -> API : Renseigner la localisation et joindre les preuves
  API -> SVC : Valider les informations de distribution
  SVC -> DB : Vérifier produit, ménage, projet et disponibilité
  DB --> SVC : Retourner les données de référence
  SVC -> SVC : Capturer GPS et horodater
  alt Canal subventionné
    DIST -> API : Saisir le prix du produit remis au ménage
    API -> SVC : Valider le prix
  else Canal gratuit
    SVC -> SVC : Ne pas demander de prix
    SVC -> SVC : Définir le paiement comme non applicable
  end
  DIST -> API : Valider la distribution
  API -> SVC : Enregistrer le mouvement
  opt Canal subventionné
    SVC -> SVC : Marquer le paiement comme payé après validation
  end
  SVC -> DB : Enregistrer distribution et preuves
  SVC -> DB : Diminuer le stock et marquer le produit distribué
  SVC -> DOL : Synchroniser la distribution
  DOL --> SVC : Confirmer la synchronisation
  SVC --> API : Confirmer la distribution
  API --> DIST : Afficher la confirmation
end
@enduml
```

## 3. Consultation des produits, lots et historiques

L'utilisateur recherche un produit par numéro de série ou lot, ou scanne son QR. PHAOS résout la référence, vérifie les données locales et Dolibarr, puis affiche la fiche, les statuts, l'historique, le stock et la localisation disponible.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 3 : Consultation des produits, lots et historiques
skinparam defaultTextAlignment center

actor "Superadmin / Responsable entreprise / Agent terrain" as U
participant "Application PHAOS" as APP
participant "API PHAOS" as API
participant "Service produits" as PROD
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

alt Recherche par numéro de série
  U -> APP : Saisir le numéro de série
  APP -> API : Demander la fiche produit
else Recherche par numéro de lot
  U -> APP : Saisir le numéro de lot
  APP -> API : Demander les produits du lot
else Scan QR
  U -> APP : Scanner le QR
  APP -> API : Résoudre le QR scanné
end

API -> PROD : Rechercher par référence ou code QR
PROD -> DB : Vérifier le QR, le produit et les lots
DB --> PROD : Retourner les données locales
PROD -> DOL : Vérifier / lire la fiche Dolibarr associée
DOL --> PROD : Retourner la fiche si elle existe
PROD -> PROD : Consolider la fiche et les statuts de mouvement
PROD -> DB : Charger l'historique et le stock
DB --> PROD : Retourner les mouvements et quantités
PROD --> API : Retourner la fiche consolidée
API --> APP : Afficher statut, historique, stock et QR

opt Cartographie disponible
  APP -> API : Demander la localisation ou le point de vente
  API -> DB : Charger les coordonnées liées au produit
  DB --> API : Retourner les coordonnées
  API --> APP : Afficher la localisation sur la carte
end
@enduml
```

## 4. Tableau de bord, KPI et cartographie

Le système agrège les données de stocks, mouvements, anomalies, ventes, distributions et organisations pour calculer les KPI et préparer les visualisations. Les informations Dolibarr sont utilisées lorsqu'elles sont nécessaires et disponibles.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 4 : Tableau de bord, KPI et cartographie
skinparam defaultTextAlignment center

actor "Superadmin" as SA
actor "Responsable entreprise" as ENT
actor "Bailleur / Ministère" as INST
participant "Application PHAOS" as APP
participant "API PHAOS" as API
participant "Service de reporting" as REPORT
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

alt Tableau de bord Superadmin
  SA -> APP : Ouvrir le tableau de bord global
  APP -> API : Demander KPI, alertes et comparaison entreprises
else Tableau de bord entreprise
  ENT -> APP : Ouvrir le tableau de bord entreprise
  APP -> API : Demander stocks, cartes et points de vente
else Tableau de bord bailleur / ministère
  INST -> APP : Ouvrir le tableau de bord institutionnel
  APP -> API : Demander régions, interventions et distributions
end

API -> REPORT : Vérifier le rôle et appliquer les filtres autorisés
REPORT -> DB : Lire organisations, produits, stocks et mouvements
DB --> REPORT : Retourner les données PHAOS
REPORT -> DB : Lire bénéficiaires, distributions et anomalies
DB --> REPORT : Retourner les données de suivi
opt Données de commande ou de stock Dolibarr nécessaires
  REPORT -> DOL : Lire les données synchronisées
  DOL --> REPORT : Retourner commandes et statuts
end
REPORT -> REPORT : Calculer KPI et agrégations temporelles
REPORT -> REPORT : Préparer graphiques, comparaisons et couches cartographiques
REPORT --> API : Retourner le tableau de bord filtré
API --> APP : Afficher indicateurs, graphiques et carte

opt Export de données disponible
  APP -> API : Demander l'export selon les filtres
  API -> REPORT : Préparer les données autorisées
  REPORT -> DB : Charger les données filtrées
  DB --> REPORT : Retourner les données
  REPORT --> API : Générer l'export
  API --> APP : Télécharger le fichier
end
@enduml
```