```mermaid
flowchart TB
    %% ==================== ACTEURS / COULOIRS (LANES) ====================
    subgraph LANE_SUPERADMIN["Rôle : Superadmin (Web)"]
        SA_START(("Début"))
        SA_CREATE_ACC["Créer compte (Resp. entreprise / Bailleur)"]
        SA_COPY_PWD["Copier mot de passe généré"]
        SA_LOGIN["Se connecter (identifiant + mdp)"]
        SA_IMPORT["Importer fichier Excel"]
        SA_REVAL["Relire et modifier si besoin le tableau"]
        SA_ACTIVATE["Cliquer sur Activer (en masse)"]
        SA_REGEN["Cliquer sur Régénérer QR code (produit ciblé)"]
        SA_SEARCH_PROD["Rechercher produit (n° série / scan QR)"]
        SA_CHECK_TR["Vérifier stock reçu vs brouillon transfert"]
        SA_GW_TR{"Stock cohérent ? (X)"}
        SA_VAL_TR["Valider transfert"]
        SA_CREATE_ANO["Créer anomalie (écart de stock)"]
        SA_GW_ANO{"Anomalie traitée ? (X)"}
        SA_TREAT_ANO["Cliquer sur Traiter"]
    end

    subgraph LANE_PHAOS["Acteur : SYSTEME PHAOS"]
        PH_CHECK_REQ{"Champs obligatoires valides ? (X)"}
        PH_GEN_PWD["Générer mdp + hacher (JWT + bcrypt)"]
        PH_AUTH_GW{"Identifiants et droits valides ? (X)"}
        PH_REDIRECT["Rediriger selon rôle"]
        PH_HIST_IMP["Enregistrer historique upload Excel"]
        PH_MAP_REF["Lire les colonnes produit, créer 1 lot par ligne et 1 produit/QR par unité"]
        PH_CTRL_AUTO["Contrôle automatique et scoring risque (Conforme / Mineur / Majeur)"]
        PH_SAVE_LOCAL["Sauvegarder localement le tableau"]
        PH_GEN_QR["Générer QR codes (image + code) via API QR"]
        PH_SAVE_QR["Enregistrer QR codes en base PHAOS (statut: non-attribué)"]
        PH_EXPORT_PDF["Exporter / imprimer planche PDF QR codes"]
        PH_GW_DUP{"Doublon QR détecté ? (X)"}
        PH_BLOCK_QR["Passer QR en bloqué + Alerte grave (rouge)"]
        PH_ACT_QR["Passer QR en activé + Produit en stock/disponible"]
        PH_REC_INV["Recevoir inventaire + notifier + historiser"]
        PH_GET_PROD["Vérifier existence et récupérer fiche produit"]
        PH_DIST_GW{"Canal distribution ? (X)"}
        PH_DIST_FREE["Enregistrer distribution gratuite + GPS + horodatage"]
        PH_DIST_SUB["Enregistrer distribution subventionnée + GPS + paiement payé"]
        PH_DIST_UPD["Décrémenter stock + passer QR/produit en distribué"]
        PH_SHIP_UPD["Valider expédition + GPS + statut en cours de transfert / en transit"]
        PH_DRAFT_TR["Valider réception + GPS + mettre quantité à déduire en brouillon"]
        PH_STOCK_TR["Ajuster stock source (-) et destination (+)"]
        PH_BLOCK_TR["Bloquer action + statut expédition bloqué"]
        PH_END(("Fin"))
    end

    subgraph LANE_DOLIBARR["Acteur : Dolibarr API"]
        DL_TIERS["Créer / gérer Tiers / Clients (entreprise / bailleur)"]
        DL_SYNC_PROD["Enregistrer fiche produit (sans QR code)"]
        DL_GET_PROD["Retourner fiche descriptive produit"]
    end

    subgraph LANE_STOCK["Rôle : Responsable Produit / Stock (Mobile)"]
        ST_INV_FORM["Saisir inventaire réception + photos + entrepôt + contact + GPS"]
    end

    subgraph LANE_AGENT["Rôle : Agent Terrain (Mobile - Distributeur / Entreprise)"]
        AG_DIST_FORM["Saisir distribution + photos + preuves"]
        AG_SHIP_FORM["Saisir début expédition + photos"]
        AG_REC_FORM["Saisir réception transfert + photos"]
    end

    subgraph LANE_ENT["Rôle : Responsable Entreprise (Web & Mobile)"]
        EN_VIEW_PROD["Consulter fiche produit + mouvements + carte PDV + bénéficiaires"]
    end

    %% ==================== 1. COMPTES & CONNEXION ====================
    SA_START --> SA_CREATE_ACC
    SA_CREATE_ACC --> PH_CHECK_REQ
    SA_CREATE_ACC -.->|"API TIERS/CLIENTS"| DL_TIERS
    PH_CHECK_REQ -->|"Oui"| PH_GEN_PWD
    PH_CHECK_REQ -->|"Non"| SA_CREATE_ACC
    PH_GEN_PWD --> SA_COPY_PWD
    SA_COPY_PWD --> SA_LOGIN
    SA_LOGIN --> PH_AUTH_GW
    PH_AUTH_GW -->|"Oui"| PH_REDIRECT
    PH_AUTH_GW -->|"Non"| SA_LOGIN

    %% ==================== 2. IMPORT, QR CODES & ACTIVATION ====================
    PH_REDIRECT --> SA_IMPORT
    SA_IMPORT --> PH_HIST_IMP
    PH_HIST_IMP --> PH_MAP_REF
    PH_MAP_REF --> PH_CTRL_AUTO
    PH_CTRL_AUTO --> SA_REVAL
    SA_REVAL --> PH_SAVE_LOCAL
    PH_SAVE_LOCAL --> PH_GEN_QR
    PH_GEN_QR --> PH_SAVE_QR
    PH_SAVE_QR -.->|"Fiche produit sans QR"| DL_SYNC_PROD
    PH_SAVE_QR --> PH_EXPORT_PDF
    PH_EXPORT_PDF --> SA_ACTIVATE
    SA_ACTIVATE --> PH_GW_DUP
    PH_GW_DUP -->|"Oui (Doublon)"| PH_BLOCK_QR
    PH_BLOCK_QR --> SA_REGEN
    SA_REGEN --> PH_GEN_QR
    PH_GW_DUP -->|"Non"| PH_ACT_QR

    %% ==================== 3. INVENTAIRE & CONSULTATION ====================
    PH_ACT_QR --> ST_INV_FORM
    ST_INV_FORM --> PH_REC_INV
    PH_REC_INV --> PH_CTRL_AUTO

    PH_ACT_QR --> SA_SEARCH_PROD
    SA_SEARCH_PROD --> PH_GET_PROD
    PH_GET_PROD -.->|"GET fiche produit"| DL_GET_PROD
    DL_GET_PROD -.->|"Fiche produit"| PH_GET_PROD

    PH_ACT_QR --> EN_VIEW_PROD
    EN_VIEW_PROD -.->|"Données produit"| DL_GET_PROD

    %% ==================== 4. DISTRIBUTION ====================
    PH_ACT_QR --> AG_DIST_FORM
    AG_DIST_FORM --> PH_DIST_GW
    PH_DIST_GW -->|"Gratuite"| PH_DIST_FREE
    PH_DIST_GW -->|"Subventionnée"| PH_DIST_SUB
    PH_DIST_FREE --> PH_DIST_UPD
    PH_DIST_SUB --> PH_DIST_UPD
    PH_DIST_UPD --> PH_END

    %% ==================== 5. TRANSFERT (EXPÉDITION & RÉCEPTION) ====================
    PH_ACT_QR --> AG_SHIP_FORM
    AG_SHIP_FORM --> PH_SHIP_UPD
    PH_SHIP_UPD --> AG_REC_FORM
    AG_REC_FORM --> PH_DRAFT_TR
    PH_DRAFT_TR --> SA_CHECK_TR
    SA_CHECK_TR --> SA_GW_TR
    SA_GW_TR -->|"Oui"| SA_VAL_TR
    SA_VAL_TR --> PH_STOCK_TR
    PH_STOCK_TR --> PH_END
    SA_GW_TR -->|"Non"| SA_CREATE_ANO
    SA_CREATE_ANO --> PH_CTRL_AUTO
    PH_CTRL_AUTO --> SA_GW_ANO
    SA_GW_ANO -->|"Oui"| SA_TREAT_ANO
    SA_TREAT_ANO --> PH_STOCK_TR
    SA_GW_ANO -->|"Non"| PH_BLOCK_TR
```