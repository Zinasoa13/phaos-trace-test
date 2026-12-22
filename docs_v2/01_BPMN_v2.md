```mermaid
flowchart TB
    %% ==================== ACTEURS / COULOIRS (LANES) ====================
    subgraph LANE_SUPERADMIN["Rôle : Superadmin (Web)"]
        SA_START(("Début"))
        SA_CREATE_ACC["Créer compte (Resp. entreprise / Bailleur / Ministère)"]
        SA_COPY_PWD["Copier mot de passe généré"]
        SA_LOGIN["Se connecter (identifiant + mdp)"]
        SA_REACT_ABO["Cliquer sur Activer dans section ABONNEMENT"]
        SA_IMPORT["Importer fichier Excel produits"]
        SA_REVAL["Relire et modifier tableau si besoin"]
        SA_ACTIVATE_QR["Cliquer sur Activer QR codes (en masse)"]
        SA_REGEN_QR["Régénérer QR code (produit ciblé)"]
        SA_SEARCH_PROD["Rechercher produit (n° série / scan QR)"]
        SA_CMD_FORM["Saisir formulaire de commande validée"]
        SA_CHECK_EXP["Vérifier stock livré (BL) vs brouillon"]
        SA_GW_EXP{"Stock livré cohérent ? (X)"}
        SA_VAL_EXP["Valider livraison commande"]
        SA_CREATE_ANO_EXP["Créer anomalie écart de stock (Expédition)"]
        SA_CHECK_TR["Vérifier stock reçu vs brouillon transfert"]
        SA_GW_TR{"Stock transfert cohérent ? (X)"}
        SA_VAL_TR["Valider transfert"]
        SA_CREATE_ANO_TR["Créer anomalie écart de stock (Transfert)"]
        SA_GW_ANO{"Anomalie traitée ? (X)"}
        SA_TREAT_ANO["Cliquer sur Traiter anomalie"]
        SA_CHECK_SAV["Vérifier dossier Garantie / Suivi d'usage"]
        SA_GW_SAV{"Décision SAV ? (X)"}
    end

    subgraph LANE_PHAOS["Acteur : SYSTEME PHAOS (Cœur Métier & Règles)"]
        PH_CHECK_REQ{"Champs obligatoires valides ? (X)"}
        PH_GEN_PWD["Générer mdp + hacher (JWT + bcrypt)"]
        PH_ABO_INIT["Activer abonnement (statut: Actif) + calculer % restant (1 mois)"]
        PH_AUTH_GW{"Identifiants et droits valides ? (X)"}
        PH_REDIRECT["Rediriger selon rôle"]
        PH_HIST_IMP["Enregistrer historique upload Excel"]
        PH_MAP_REF["Mapper données + générer n° série et n° lot"]
        PH_CTRL_AUTO["Contrôle automatique + scoring risque (Conforme / Mineur / Majeur)"]
        PH_SAVE_LOCAL["Sauvegarder localement le tableau"]
        PH_GEN_QR["Générer QR codes (image + code) via API QR"]
        PH_SAVE_QR["Stocker QR codes en base PHAOS (statut: non-attribué)"]
        PH_EXPORT_PDF["Exporter / imprimer planche PDF QR codes"]
        PH_GW_DUP{"Doublon QR détecté ? (X)"}
        PH_BLOCK_QR["Passer QR en bloqué + Alerte grave (rouge)"]
        PH_ACT_QR["Passer QR en activé + Produit en stock/disponible"]
        PH_REC_INV["Recevoir inventaire + notifier + historiser"]
        PH_GET_PROD["Vérifier existence et récupérer fiche produit"]
        PH_EXP_START["Valider début expédition + GPS + afficher unités en transit"]
        PH_EXP_DELIV["Valider livraison + GPS + mettre quantité à déduire en brouillon"]
        PH_EXP_BLOCK["Bloquer action + statut expédition bloqué"]
        PH_VENTE_REC["Récupérer GPS + horodater Vente + statut QR/produit vendu"]
        PH_DIST_GW{"Canal distribution ? (X)"}
        PH_DIST_FREE["Enregistrer distribution gratuite + GPS + horodatage"]
        PH_DIST_SUB["Enregistrer distribution subventionnée + GPS + paiement payé"]
        PH_DIST_UPD["Décrémenter stock + statut QR/produit distribué"]
        PH_GAR_ACT["Activer Garantie (1 mois) + calculer % + statut Sous-garantie"]
        PH_TR_START["Valider début transfert + GPS + statut en cours de transfert + unités en transit"]
        PH_TR_REC["Valider réception transfert + GPS + quantité à déduire en brouillon"]
        PH_TR_STOCK["Ajuster stock entrepôt source (-) et destination (+)"]
        PH_TR_BLOCK["Bloquer action + statut transfert bloqué"]
        PH_RET_UPD["Récupérer GPS + horodater Retour + entrée en stock + statut En stock"]
        PH_REB_UPD["Récupérer GPS + horodater Rebut + sortie stock + statut Rebuté + bloquer QR/produit"]
        PH_SAV_REC["Récupérer GPS + horodater Suivi d'usage (Utilisation / Incident / Satisfaction)"]
        PH_END(("Fin"))
    end

    subgraph LANE_DOLIBARR["Acteur : Dolibarr API"]
        DL_TIERS["Créer / gérer Tiers / Clients (entreprise / bailleur / ministère)"]
        DL_SYNC_PROD["Enregistrer fiche produit (sans QR code)"]
        DL_GET_PROD["Retourner fiche descriptive produit"]
        DL_CMD_CREATE["Enregistrer commande + Bon de commande + statut validée + produit/QR réservé"]
        DL_CMD_SHIP["Passer commande en cours d'expédition + déclencher unités en transit"]
        DL_CMD_DELIV["Passer commande délivrée + générer Bon de livraison"]
        DL_CMD_STOCK["Diminuer automatiquement le stock commande"]
        DL_VENTE_SYNC["Diminuer stock + créer facture (payée) + synchroniser fiche produit"]
    end

    subgraph LANE_CLIENTS["Rôle : Clients Abonnés (Resp. Entreprise Web/Mobile & Bailleur / Ministère Web)"]
        CL_GW_ABO{"Abonnement actif (< 1 mois) ? (X)"}
        CL_BLOCK_UI["Interface bloquée"]
        CL_ACCESS_DASH["Accéder Dashboard (Bailleur/Ministère) ou Scan/Recherche + Carte PDV (Resp. Entreprise)"]
    end

    subgraph LANE_STOCK["Rôle : Responsable Produit / Stock (Mobile)"]
        ST_INV_FORM["Saisir inventaire réception + photos + entrepôt + contact + GPS"]
    end

    subgraph LANE_AGENT["Rôle : Agent Terrain (Mobile - Indépendant sans organisation)"]
        AG_GW_CHANNEL{"Canal terrain ? (X)"}
        AG_EXP_START["Expédition (PHAOS) : Début expédition + photos"]
        AG_EXP_DELIV["Expédition (PHAOS) : Livraison + photos"]
        AG_VENTE["Vente (Revendeur) : Formulaire + prix + photos + preuves"]
        AG_DIST["Distribution (Distributeur) : Formulaire + photos + preuves"]
        AG_TR_START["Transfert (Entreprise) : Début transfert + photos"]
        AG_TR_REC["Transfert (Entreprise) : Réception transfert + photos"]
        AG_RETOUR["Retour (PHAOS/Distributeur/Revendeur) : Formulaire + photos"]
        AG_REBUT["Rebut (PHAOS/Distributeur) : Formulaire + photos"]
        AG_SAV["SAV Suivi d'usage (PHAOS/Distributeur) : Formulaire ménage + utilisation/incident + étoiles"]
    end

    %% ==================== 1. COMPTES, CONNEXION & ABONNEMENT ====================
    SA_START --> SA_CREATE_ACC
    SA_CREATE_ACC --> PH_CHECK_REQ
    SA_CREATE_ACC -.->|"API TIERS/CLIENTS"| DL_TIERS
    PH_CHECK_REQ -->|"Oui"| PH_GEN_PWD
    PH_CHECK_REQ -->|"Non"| SA_CREATE_ACC
    PH_GEN_PWD --> PH_ABO_INIT
    PH_ABO_INIT --> SA_COPY_PWD
    SA_COPY_PWD --> SA_LOGIN
    SA_LOGIN --> PH_AUTH_GW
    PH_AUTH_GW -->|"Oui"| PH_REDIRECT
    PH_AUTH_GW -->|"Non"| SA_LOGIN

    PH_REDIRECT --> CL_GW_ABO
    CL_GW_ABO -->|"Oui (Actif)"| CL_ACCESS_DASH
    CL_GW_ABO -->|"Non (Expiré)"| CL_BLOCK_UI
    CL_BLOCK_UI --> SA_REACT_ABO
    SA_REACT_ABO --> PH_ABO_INIT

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
    PH_EXPORT_PDF --> SA_ACTIVATE_QR
    SA_ACTIVATE_QR --> PH_GW_DUP
    PH_GW_DUP -->|"Oui (Doublon)"| PH_BLOCK_QR
    PH_BLOCK_QR --> SA_REGEN_QR
    SA_REGEN_QR --> PH_GEN_QR
    PH_GW_DUP -->|"Non"| PH_ACT_QR

    %% ==================== 3. INVENTAIRE & CONSULTATION ====================
    PH_ACT_QR --> ST_INV_FORM
    ST_INV_FORM --> PH_REC_INV
    PH_REC_INV --> PH_CTRL_AUTO

    PH_ACT_QR --> SA_SEARCH_PROD
    SA_SEARCH_PROD --> PH_GET_PROD
    PH_GET_PROD -.->|"GET fiche produit"| DL_GET_PROD
    DL_GET_PROD -.->|"Fiche produit"| PH_GET_PROD

    %% ==================== 4. COMMANDE & EXPÉDITION (DOLIBARR) ====================
    PH_ACT_QR --> SA_CMD_FORM
    SA_CMD_FORM -.->|"Formulaire commande"| DL_CMD_CREATE
    DL_CMD_CREATE --> AG_EXP_START
    AG_EXP_START --> PH_EXP_START
    PH_EXP_START -.->|"API début expédition"| DL_CMD_SHIP
    DL_CMD_SHIP --> AG_EXP_DELIV
    AG_EXP_DELIV --> PH_EXP_DELIV
    PH_EXP_DELIV -.->|"API livraison"| DL_CMD_DELIV
    DL_CMD_DELIV --> SA_CHECK_EXP
    SA_CHECK_EXP --> SA_GW_EXP
    SA_GW_EXP -->|"Oui"| SA_VAL_EXP
    SA_VAL_EXP -.->|"Valider BL"| DL_CMD_STOCK
    DL_CMD_STOCK --> PH_END
    SA_GW_EXP -->|"Non"| SA_CREATE_ANO_EXP
    SA_CREATE_ANO_EXP --> PH_CTRL_AUTO

    %% ==================== 5. OPERATIONS TERRAIN (VENTE, DISTRIBUTION, TRANSFERT, SAV) ====================
    PH_ACT_QR --> AG_GW_CHANNEL

    %% --- Vente ---
    AG_GW_CHANNEL -->|"Vente"| AG_VENTE
    AG_VENTE --> PH_VENTE_REC
    PH_VENTE_REC -.->|"Sync vente + facture + stock"| DL_VENTE_SYNC
    PH_VENTE_REC --> PH_GAR_ACT

    %% --- Distribution ---
    AG_GW_CHANNEL -->|"Distribution"| AG_DIST
    AG_DIST --> PH_DIST_GW
    PH_DIST_GW -->|"Gratuite"| PH_DIST_FREE
    PH_DIST_GW -->|"Subventionnée"| PH_DIST_SUB
    PH_DIST_FREE --> PH_DIST_UPD
    PH_DIST_SUB --> PH_DIST_UPD
    PH_DIST_UPD --> PH_GAR_ACT

    %% --- Garantie & Suivi d'usage SAV ---
    PH_GAR_ACT --> AG_SAV
    AG_SAV --> PH_SAV_REC
    PH_SAV_REC --> SA_CHECK_SAV
    SA_CHECK_SAV --> SA_GW_SAV
    SA_GW_SAV -->|"Retour"| AG_RETOUR
    SA_GW_SAV -->|"Rebut"| AG_REBUT

    %% --- Transfert ---
    AG_GW_CHANNEL -->|"Transfert"| AG_TR_START
    AG_TR_START --> PH_TR_START
    PH_TR_START --> AG_TR_REC
    AG_TR_REC --> PH_TR_REC
    PH_TR_REC --> SA_CHECK_TR
    SA_CHECK_TR --> SA_GW_TR
    SA_GW_TR -->|"Oui"| SA_VAL_TR
    SA_VAL_TR --> PH_TR_STOCK
    PH_TR_STOCK --> PH_END
    SA_GW_TR -->|"Non"| SA_CREATE_ANO_TR
    SA_CREATE_ANO_TR --> PH_CTRL_AUTO

    %% --- Traitement commun des anomalies (Expédition / Transfert) ---
    PH_CTRL_AUTO --> SA_GW_ANO
    SA_GW_ANO -->|"Oui (Traitée)"| SA_TREAT_ANO
    SA_TREAT_ANO -.->|"Si Expédition"| DL_CMD_STOCK
    SA_TREAT_ANO -->|"Si Transfert"| PH_TR_STOCK
    SA_GW_ANO -->|"Non (Non traitée)"| PH_EXP_BLOCK
    SA_GW_ANO -->|"Non (Non traitée)"| PH_TR_BLOCK

    %% --- Retour & Rebut directs ---
    AG_GW_CHANNEL -->|"Retour"| AG_RETOUR
    AG_RETOUR --> PH_RET_UPD
    PH_RET_UPD --> PH_END

    AG_GW_CHANNEL -->|"Rebut"| AG_REBUT
    AG_REBUT --> PH_REB_UPD
    PH_REB_UPD --> PH_END
```