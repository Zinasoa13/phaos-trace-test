# Diagrammes de séquence — Fonctionnalités clés (v2)

Ce document présente les diagrammes de séquence des fonctionnalités de [usecase_v3.md](../../diagramme_final/usecase/usecase_v3.md). Pour rester lisibles, les diagrammes les plus volumineux sont **divisés en deux** (1.1 / 1.2, 2.1 / 2.2, 3.1 / 3.2, 4.1.1 / 4.1.2, 5.1 / 5.2). Les échanges sont établis uniquement à partir de ce qui est codé dans `apps/api/src/modules` (contrôleurs, services, événements) et dans les applications `apps/web` et `apps/mobile`.

## Sommaire

1. Génération des QR codes (plateforme web) : [1.1 Prévisualisation et génération](#11-prévisualisation-et-génération-dun-lot) · [1.2 Contrôle, blocage, régénération, export](#12-contrôle-blocage-régénération-et-export)
2. Enregistrement des mouvements (application mobile) : [2.1 Vente](#21-vente) · [2.2 Distribution et SAV](#22-distribution-et-sav)
3. Anomalies et alertes (plateforme web) : [3.1 Détection et alerte](#31-détection-et-génération-de-lalerte) · [3.2 Consultation et traitement](#32-consultation-et-traitement)
4. Consultation : [4.1.1 Traçabilité et historique (web)](#411-traçabilité-et-historique-web) · [4.1.2 Vérification et preuves (web)](#412-vérification-et-preuves-web) · [4.2 Application mobile](#42-application-mobile)
5. Tableau de bord (plateforme web) : [5.1 Indicateurs](#51-tableau-de-bord-et-indicateurs) · [5.2 Cartographie et rapport](#52-cartographie-et-rapport-unifié)

## Conventions

- Thème `vp.puml` (Visual Paradigm) avec participants soulignés, comme dans le modèle de référence ; mêmes directives d'espacement que les cas d'utilisation (`linetype ortho`, `nodesep 110`, `ranksep 160`).
- Chaque diagramme respecte le support de son cas d'utilisation : « Plateforme web » ou « Application mobile ».
- Les noms de messages correspondent aux routes et méthodes réelles.
- Les blocs `alt` / `opt` représentent les branches effectivement présentes dans le code.

---

## 1. Génération des QR codes (plateforme web)

### 1.1 Prévisualisation et génération d'un lot

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 1.1 : Prévisualisation et génération d'un lot de QR codes (plateforme web)

actor Superadmin as SA
participant "Plateforme web" as UI
participant "QrController" as CTRL
participant "QrService" as SVC
participant "QrCodeGenerator" as GEN
participant "QrStorage" as STO
database "Base PHAOS" as DB

SA -> UI : saisir les numéros de série du lot
activate UI
UI -> CTRL : POST /qrcodes/preview-batch(numeroSeries, referenceLot)
activate CTRL
CTRL -> SVC : previsualiserBatch(numeroSeries, referenceLot)
activate SVC
SVC -> GEN : genererPayload(numeroSerie)
GEN --> SVC : payload signé (HMAC)
SVC -> DB : find(codes_qr existants)
DB --> SVC : codesExistants
SVC --> CTRL : qrcodes (en mémoire, sans écriture)
deactivate SVC
CTRL --> UI : aperçu du lot
deactivate CTRL

SA -> UI : valider la génération
UI -> CTRL : POST /qrcodes/generate-batch(numeroSeries)
activate CTRL
CTRL -> SVC : genererBatch(numeroSeries)
activate SVC
SVC -> DB : find(produits par numéro de série)
DB --> SVC : produits
loop pour chaque produit connu
    SVC -> GEN : genererQrCodeComplet(numeroSerie)
    GEN --> SVC : payload HMAC + image PNG
    SVC -> STO : sauvegarderImage(png, code)
    STO --> SVC : url_image
end
SVC -> DB : transaction : save(codes_qr, statut non_attribue)
DB --> SVC : QR créés
SVC --> CTRL : ResultatGenerationBatch (générés, inconnus)
deactivate SVC
CTRL --> UI : QR générés
deactivate CTRL
UI --> SA : afficher le lot généré
deactivate UI
@enduml
```

### 1.2 Contrôle, blocage, régénération et export

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 1.2 : Contrôle, blocage, régénération et export des QR codes (plateforme web)

actor Superadmin as SA
participant "Plateforme web" as UI
participant "QrController" as CTRL
participant "QrService" as SVC
participant "QrCodeGenerator /\nQrStorage" as GEN
participant "AlerteAnomalieService" as ALR
database "Base PHAOS" as DB

SA -> UI : choisir une action sur les QR
activate UI
alt Vérifier les doublons
    UI -> CTRL : POST /qrcodes/verify-duplicates(ids)
    CTRL -> SVC : verifierDoublon(listeCodeQrIds)
    SVC -> DB : find(codes_qr)
    DB --> SVC : enregistrements
    SVC --> UI : sains / doublons / anomalies
else Bloquer un QR
    UI -> CTRL : POST /qrcodes/{id}/bloquer(motif)
    CTRL -> SVC : bloquer(qrId, motif, userId)
    activate SVC
    SVC -> DB : statut QR = bloque ; produit.score_risque = 1
    SVC -> ALR : declencherAlerte(type DOUBLON_QR, ...)
    ALR --> SVC : alerte rouge (grave)
    SVC --> UI : QR bloqué + alerte
    deactivate SVC
else Régénérer un QR
    UI -> CTRL : POST /qrcodes/{id}/regenerate
    CTRL -> SVC : regenerer(produitId, userId)
    activate SVC
    SVC -> DB : ancien QR = bloque
    SVC -> GEN : genererQrCodeComplet(numeroSerie) puis sauvegarderImage
    GEN --> SVC : nouveau QR (PNG, url_image)
    SVC -> DB : save(nouveau QR non_attribue) ; produit.code_qr_id
    SVC -> ALR : marquerRegenerationEnCours(produitId)
    SVC --> UI : nouveau QR
    deactivate SVC
else Exporter les étiquettes en PDF
    UI -> CTRL : GET /qrcodes/export-pdf-selection
    CTRL -> SVC : exporterSelectionPdf(ids, user, libelleTranche)
    SVC --> UI : fichier PDF (planche d'étiquettes)
end
UI --> SA : afficher le résultat
deactivate UI
@enduml
```

---

## 2. Enregistrement des mouvements de produit (application mobile)

### 2.1 Vente

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 2.1 : Enregistrement d'une vente (application mobile)

actor "Agent terrain / Revendeur" as AG
participant "Application mobile" as APP
participant "VentesController" as API
participant "VentesService" as SVC
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

AG -> APP : saisir la vente (revendeur, ménage par l'agent ou ménage par le revendeur)
activate APP
APP -> APP : capturer le GPS, joindre les photos et la facture
APP -> API : POST /ventes/revendeur | /menage-agent | /menage-revendeur (JWT)
activate API
API -> SVC : creerVenteRevendeur / creerVenteMenageAgent / creerVenteMenageRevendeur
activate SVC
SVC -> DB : résoudre les produits (identifiants, numéros de série, QR)
DB --> SVC : produits
alt aucun produit trouvé
    SVC --> API : erreur 400
else produits trouvés
    SVC -> DB : transaction : save(Vente, VenteProduit)
    SVC -> DB : produit.statut_stock = distribue ; QR = distribue
    SVC -> DB : save(PiecePreuve : photos)
    opt facture de paiement absente
        SVC -> DB : enregistrerManquePreuveFacture (anomalie)
    end
    SVC -> SVC : émettre l'événement vente validée (garantie, stock.mouvement)
    SVC -> DOL : synchroniserVenteDolibarr (non bloquant)
    DOL --> SVC : résultat de synchronisation
end
SVC --> API : vente enregistrée
deactivate SVC
API --> APP : confirmation
deactivate API
APP --> AG : afficher le résultat
deactivate APP
@enduml
```

### 2.2 Distribution et SAV

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 2.2 : Enregistrement d'une distribution ou d'une opération SAV (application mobile)

actor "Agent terrain" as AG
participant "Application mobile" as APP
participant "API PHAOS\n(Distributions, SAV)" as API
participant "DistributionsService /\nServices SAV" as SVC
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

AG -> APP : saisir le mouvement
activate APP
APP -> APP : capturer le GPS et les photos
APP -> API : envoi du mouvement (JWT) + fichiers
activate API
API -> SVC : appel du service selon le canal
activate SVC

alt Distribution (gratuite ou subventionnée)
    SVC -> DB : contrôler produit en stock, QR actif, projet, ménage, quota région
    alt contrôle échoué
        SVC --> API : erreur (409 / 400 / 404)
    else contrôles réussis
        SVC -> DB : transaction : save(Distribution, PiecePreuve)
        SVC -> DB : produit et QR = distribue ; entrepot.stock_disponible - unités
        opt écart de quota ou stock insuffisant
            SVC -> DB : enregistrerAnomalie (alerte)
        end
        SVC -> DOL : synchroniserDistribution (en_attente puis synchronisee)
    end
else Retour
    SVC -> DB : transaction : save(Retour, PiecePreuve)
    SVC -> DB : entrepot.stock_disponible + 1 ; produit = en_stock ; QR = active
else Rebut
    SVC -> DB : transaction : save(Rebut, PiecePreuve)
    SVC -> DB : entrepot.stock_disponible - 1 ; produit et QR rebutés définitivement
else Remplacement
    SVC -> DB : transaction : save(Remplacement) ; nouveau produit = distribue
    SVC -> DB : entrepot.stock_disponible - 1
end

SVC -> SVC : émettre l'événement stock.mouvement
SVC --> API : mouvement enregistré
deactivate SVC
API --> APP : confirmation
deactivate API
APP --> AG : afficher le résultat
deactivate APP
@enduml
```

---

## 3. Gestion des anomalies et alertes (plateforme web)

### 3.1 Détection et génération de l'alerte

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 3.1 : Détection d'une anomalie et génération de l'alerte (plateforme web)

participant "Service métier\n(QR, ventes, distributions)" as MET
participant "AnomaliesService /\nAlerteAnomalieService" as ANO
participant "AuditService" as AUD
participant "QrAlertsGateway\n(WebSocket)" as WS
participant "Plateforme web" as UI
database "Base PHAOS" as DB

MET -> ANO : enregistrerAnomalie / declencherAlerte(type, description, produit, QR)
activate ANO
opt alerte de doublon QR déjà ouverte ou en cours
    ANO --> MET : alerte existante (pas de doublon d'alerte)
end
ANO -> ANO : definirGravite(type) : critique (rouge) / élevée (orange) / moyenne (jaune)
ANO -> DB : save(alertes_anomalies : gravité, couleur, score de risque, statut ouverte)
DB --> ANO : alerte enregistrée
ANO -> AUD : log(ANOMALIE_DETECTEE)
ANO -> WS : emettreAlerte(alerte)
WS --> UI : alerte en temps réel (Superadmin)
ANO -> ANO : émettre l'événement anomalie.detectee (notifications)
ANO --> MET : alerte
deactivate ANO
@enduml
```

### 3.2 Consultation et traitement

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 3.2 : Consultation et traitement des alertes (plateforme web)

actor Superadmin as SA
actor "Responsable entreprise" as RE
participant "Plateforme web" as UI
participant "AnomaliesController" as CTRL
participant "AlerteAnomalieService" as ANO
participant "QrAlertsGateway\n(WebSocket)" as WS
database "Base PHAOS" as DB

SA -> UI : ouvrir les alertes
activate UI
UI -> CTRL : GET /anomalies?statut=&couleur=
CTRL -> ANO : obtenirAlertes(filtres)
ANO -> DB : find (tri par gravité puis date)
DB --> ANO : alertes
ANO --> UI : liste des alertes
RE -> UI : consulter les alertes
UI -> CTRL : GET /anomalies et GET /anomalies/{id}
CTRL -> ANO : obtenirAlertes / obtenirAlerteParId
ANO --> UI : liste et détail

alt Changer le statut (Superadmin)
    SA -> UI : choisir le statut (ouverte, en_cours, resolue)
    UI -> CTRL : PATCH /anomalies/{id}/statut
    CTRL -> ANO : changerStatut(id, statut)
else Traiter l'anomalie (Superadmin)
    SA -> UI : cliquer sur Traiter
    UI -> CTRL : PATCH /anomalies/{id}/traiter
    CTRL -> ANO : traiter(id)
end
activate ANO
ANO -> DB : save(statut mis à jour, date_resolution)
ANO -> WS : emettreAlerteMiseAJour(alerte)
ANO -> ANO : émettre l'événement alerte.updated / anomalie.traitee
ANO --> UI : alerte mise à jour
deactivate ANO
UI --> SA : afficher l'alerte mise à jour
deactivate UI
@enduml
```

---

## 4. Consultation des produits et historiques

### 4.1 Plateforme web

#### 4.1.1 Traçabilité et historique (web)

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 4.1.1 : Traçabilité et historique des mouvements (plateforme web)

actor "Superadmin / Responsable entreprise / Ministère" as U
participant "Plateforme web" as UI
participant "API PHAOS\n(contrôleurs)" as API
participant "ProductHistoryService /\nHistoriqueService" as SVC
database "Base PHAOS" as DB

U -> UI : ouvrir la traçabilité ou l'historique
activate UI
UI -> API : requête GET (JWT + filtres)
activate API
API -> API : vérifier le rôle (@Roles)
API -> SVC : appel du service selon la page
activate SVC

alt Traçabilité d'un produit (Superadmin, Responsable entreprise)
    SVC -> DB : obtenirHistoriqueParNumeroSerie(numeroSerie, user)
    DB --> SVC : produit et mouvements
else Historique des mouvements (Superadmin, Responsable entreprise, Ministère)
    SVC -> SVC : perimetre(user)
    SVC -> DB : journal(user, filtres) : requête filtrée et paginée
    DB --> SVC : lignes du journal
    opt exporter l'historique
        SVC --> API : exporterCsv(user, filtres)
    end
end

SVC --> API : résultat
deactivate SVC
API --> UI : données (JSON ou CSV)
deactivate API
UI --> U : afficher la consultation
deactivate UI
@enduml
```

#### 4.1.2 Vérification et preuves (web)

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 4.1.2 : Vérification des mouvements et galerie des preuves (plateforme web)

actor "Superadmin / Responsables / Ministère" as U
participant "Plateforme web" as UI
participant "API PHAOS\n(contrôleurs)" as API
participant "VerificationService /\nMouvementsPhotosService" as SVC
database "Base PHAOS" as DB

U -> UI : ouvrir la vérification ou la galerie
activate UI
UI -> API : requête GET (JWT + filtres)
activate API
API -> API : vérifier le rôle (@Roles)
API -> SVC : appel du service selon la page
activate SVC

alt Vérification des mouvements (Superadmin, responsables, Ministère)
    SVC -> DB : listerMouvements : ventes, distributions, retours, rebuts, anomalies
    DB --> SVC : mouvements avec statut et anomalies
    opt détail d'un mouvement
        UI -> API : GET /verification/mouvements/{id}
        API -> SVC : obtenirMouvement(id)
        SVC --> UI : détail et anomalies
    end
else Galerie des preuves photos (Superadmin)
    SVC -> DB : lister(filtres)
    DB --> SVC : photos
    opt afficher le fichier
        UI -> API : GET /mouvements-photos/{id}/fichier
        API -> SVC : fichier(id)
        SVC --> UI : image
    end
end

SVC --> API : résultat
deactivate SVC
API --> UI : données
deactivate API
UI --> U : afficher la consultation
deactivate UI
@enduml
```

### 4.2 Application mobile

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 4.2 : Consultation des produits (application mobile)

actor "Responsable entreprise" as U
participant "Application mobile" as APP
participant "ProductsController" as CTRL
participant "ProductsService" as SVC
database "Base PHAOS" as DB
participant "Dolibarr API" as DOL

U -> APP : saisir un numéro de série ou scanner le QR
activate APP
APP -> CTRL : GET /products/search?q=
activate CTRL
CTRL -> SVC : rechercher(query, user)
activate SVC
SVC -> DB : recherche (numéro de série partiel, QR)
DB --> SVC : produits
SVC --> CTRL : liste des produits
deactivate SVC
CTRL --> APP : résultats
deactivate CTRL
U -> APP : sélectionner un produit

APP -> CTRL : GET /products/{id}/details
activate CTRL
CTRL -> SVC : obtenirDetails(id, user)
activate SVC
SVC -> DB : findOne(produit) ; calculerSituationProduit
DB --> SVC : produit et situation
alt produit synchronisé avec Dolibarr
    SVC -> DOL : récupérer la fiche (avec cache)
    DOL --> SVC : fiche descriptive
else produit non synchronisé ou fiche indisponible
    SVC -> SVC : fiche locale seule
end
SVC --> CTRL : fiche produit
deactivate SVC
CTRL --> APP : fiche
deactivate CTRL

opt consulter l'historique
    APP -> CTRL : GET /products/{id}/history
    CTRL -> SVC : historique du produit
    SVC -> DB : find(mouvements du produit)
    DB --> SVC : mouvements
    SVC --> APP : historique
end
APP --> U : afficher la fiche et l'historique
deactivate APP
@enduml
```

---

## 5. Tableau de bord et cartographie (plateforme web)

### 5.1 Tableau de bord et indicateurs

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 5.1 : Tableau de bord et indicateurs (plateforme web)

actor "Superadmin / Responsable entreprise / Ministère" as U
participant "Plateforme web" as UI
participant "DashboardController" as CTRL
participant "DashboardService" as DASH
database "Base PHAOS" as DB

U -> UI : ouvrir le tableau de bord
activate UI
UI -> CTRL : GET /dashboard/{superadmin | entreprise | institutionnel}
activate CTRL
CTRL -> CTRL : vérifier le rôle (@Roles)
CTRL -> DASH : obtenirSuperadmin / obtenirEntreprise(user) / obtenirInstitutionnel(user)
activate DASH
alt Superadmin
    DASH -> DASH : construireVueEntreprise + construireVueInstitutionnelle (global)
else Responsable entreprise
    DASH -> DB : produits, ventes du mois, chiffre d'affaires, distributions, QR actifs
    DB --> DASH : KPI (stock total, taux d'atteinte, ventes récentes)
else Ministère
    DASH -> DB : projets, quotas, distributions réalisées
    DB --> DASH : KPI (reste à distribuer, taux d'avancement)
end
DASH --> CTRL : indicateurs et tableaux
deactivate DASH
CTRL --> UI : tableau de bord
deactivate CTRL
UI --> U : afficher les indicateurs
deactivate UI
@enduml
```

### 5.2 Cartographie et rapport unifié

```plantuml
@startuml
skinparam defaultFontSize 14
skinparam defaultFontColor #333333
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/vp.puml
skinparam sequenceParticipant underline
skinparam vpDiagramType InteractionDiagram
skinparam linetype ortho
skinparam nodesep 110
skinparam ranksep 160
skinparam defaultTextAlignment center
title Fonctionnalité 5.2 : Cartographie et rapport unifié (plateforme web)

actor "Superadmin / Responsable entreprise / Ministère" as U
participant "Plateforme web" as UI
participant "Contrôleurs\n(cartographie, rapports)" as CTRL
participant "CartographieService" as CARTO
participant "UnifiedReportService" as REP
database "Base PHAOS" as DB

U -> UI : choisir la carte ou le rapport
activate UI
alt Cartographie
    UI -> CTRL : GET /cartographie/{donnees | entreprise | institutionnelle}?region=
    activate CTRL
    CTRL -> CARTO : obtenirDonnees(user, region)
    CARTO -> DB : mouvements (ventes, distributions, SAV)
    DB --> CARTO : points GPS mobile ou région
    CARTO --> UI : points de la carte
    deactivate CTRL
else Rapport unifié
    UI -> CTRL : GET /reports/unified
    activate CTRL
    CTRL -> REP : obtenirRapport(filtres)
    REP -> DB : agrégation des indicateurs
    DB --> REP : données
    REP --> UI : rapport
    opt exporter le rapport
        UI -> CTRL : GET /reports/unified/export
        CTRL -> REP : exporter(rapport, format)
        REP --> UI : fichier (csv, xlsx ou pdf)
    end
    deactivate CTRL
end
UI --> U : afficher la carte ou le rapport
deactivate UI
@enduml
```
