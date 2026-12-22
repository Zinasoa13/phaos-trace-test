# GESTION DES COMPTES, ACCÈS ET RÔLES :
Description :
Le Superadmin crée et administre les utilisateurs PHAOS, les entreprises, les bailleurs et les ministères. Les entités `User`, `Role`, `Permission`, `Organization` et `AgentType` structurent les rôles, sous-rôles, organisations et types d'agents. Le système synchronise les tiers institutionnels avec Dolibarr, génère les informations d'activation et contrôle les sessions et les droits d'accès.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    MAN["👤 Responsable entreprise"]
    INST["👤 Bailleur / Ministère"]
    AG["👤 Agent terrain"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Gestion des comptes"]
        C1(("Créer un compte"))
        C2(("Créer une entreprise"))
        C3(("Synchroniser le tiers Dolibarr"))
        C4(("Générer les identifiants"))
        C5(("Attribuer un rôle"))
        C6(("Valider ou rejeter un compte institutionnel"))
        C7(("Modifier ou désactiver un compte"))
    end

    SA --> C1
    SA --> C2
    SA --> C3
    SA --> C4
    SA --> C5
    SA --> C6
    SA --> C7
    C1 --> SYS
    C2 --> SYS
    C3 --> DOL
    C4 --> SYS
    C6 --> SYS
    C1 -.-> C5
    C1 -.-> C4
    MAN --> SYS
    INST --> SYS
    AG --> SYS
```

# CONNEXION ET GESTION DES SESSIONS :
Description :
Chaque utilisateur se connecte avec son nom d'utilisateur et son mot de passe. Le système vérifie les identifiants, produit les jetons JWT, conserve la session, applique les permissions et redirige vers le tableau de bord correspondant au rôle. Le changement de mot de passe et la déconnexion sont également suivis.
```mermaid
flowchart LR
    U["👤 Utilisateur"]
    SA["👤 Superadmin"]
    MAN["👤 Responsable"]
    AG["👤 Agent mobile"]
    SYS["Système PHAOS"]

    subgraph UC["Authentification"]
        A1(("Se connecter"))
        A2(("Vérifier les identifiants"))
        A3(("Créer une session"))
        A4(("Générer les jetons"))
        A5(("Changer le mot de passe"))
        A6(("Se déconnecter"))
        A7(("Accéder au tableau de bord"))
        A8(("Restaurer un accès expiré"))
    end

    U --> A1
    U --> A5
    U --> A6
    U --> A7
    SA --> A8
    MAN --> A7
    AG --> A7
    A1 --> A2
    A2 --> A3
    A2 --> A4
    A3 --> SYS
    A4 --> SYS
```

# GESTION DES ABONNEMENTS :
Description :
Les comptes entreprise, bailleur et ministère disposent d'un abonnement actif sur un cycle de 30 jours. Le système calcule automatiquement l'expiration, le pourcentage restant et le blocage d'accès. Le Superadmin peut réactiver ou suspendre un abonnement.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    ENT["👤 Responsable entreprise"]
    INST["👤 Bailleur / Ministère"]
    SYS["Système PHAOS"]

    subgraph UC["Abonnement"]
        B1(("Créer l'abonnement"))
        B2(("Calculer le cycle de 30 jours"))
        B3(("Afficher le pourcentage restant"))
        B4(("Vérifier l'activité"))
        B5(("Suspendre ou expirer"))
        B6(("Bloquer les accès"))
        B7(("Réactiver l'abonnement"))
        B8(("Renouveler l'abonnement"))
    end

    SA --> B7
    SA --> B8
    ENT --> B3
    ENT --> B4
    INST --> B3
    INST --> B4
    B1 --> SYS
    B2 --> SYS
    B4 --> SYS
    B5 --> SYS
    B6 --> SYS
    SYS --> B3
```

# GESTION DES ORGANISATIONS, PROJETS ET ENTREPÔTS :
Description :
Les organisations sont classées par type PHAOS, entreprise, ministère, bailleur, revendeur ou distributeur. Les projets couvrent des régions et peuvent être reliés à une distribution et à des institutions. Les entrepôts portent les stocks disponibles, les unités en transit, la localisation et les organisations associées.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    INST["👤 Ministère / Bailleur"]
    SYS["Système PHAOS"]

    subgraph UC["Référentiels"]
        O1(("Gérer une organisation"))
        O2(("Associer des profils"))
        O3(("Créer ou modifier un projet"))
        O4(("Sélectionner les régions"))
        O5(("Créer un entrepôt"))
        O6(("Localiser un entrepôt"))
        O7(("Associer des organisations"))
        O8(("Consulter les stocks"))
    end

    SA --> O1
    SA --> O3
    SA --> O5
    SA --> O6
    SA --> O7
    SA --> O8
    INST --> O3
    INST --> O4
    O1 --> SYS
    O3 --> SYS
    O5 --> SYS
    O8 --> SYS
```

# IMPORTATION GLOBALE DES DONNÉES :
Description :
Le Superadmin importe les produits, ménages et clients institutionnels depuis des fichiers Excel/CSV, ou récupère et synchronise les commandes validées depuis Dolibarr. Le système contrôle les fichiers et conserve l'historique des imports; la prévisualisation et la correction des lignes s'appliquent au parcours d'import des produits. La validation de l'inventaire initial est une fonctionnalité distincte.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Importation des données"]
        I1(("Choisir le type de données"))
        I2(("Importer les produits Excel / CSV"))
        I3(("Importer les ménages Excel / CSV"))
        I4(("Importer les clients institutionnels"))
        I5(("Analyser et contrôler les fichiers"))
        I6(("Prévisualiser et corriger les lignes"))
        I7(("Générer les références série et lot des produits"))
        I8(("Valider la préparation des données"))
        I9(("Enregistrer l'historique des imports"))
        I10(("Récupérer les commandes validées"))
        I11(("Synchroniser les commandes localement"))
        I12(("Importer et enregistrer les ménages"))
        I13(("Créer les comptes institutionnels"))
    end

    SA --> I1
    I1 -->|Produits| I2
    I1 -->|Ménages| I3
    I1 -->|Clients institutionnels| I4
    I1 -->|Commandes| I10
    I2 --> I5
    I3 --> I5
    I4 --> I5
    I5 -->|Produits| I6
    I6 --> I7
    I7 --> I8
    I8 --> SYS
    I8 --> I9
    I5 -->|Ménages| I12
    I12 --> I9
    I5 -->|Clients institutionnels| I13
    I13 --> I9
    I13 --> DOL
    I10 --> DOL
    DOL --> I11
    I11 --> SYS
```

# INVENTAIRE INITIAL DES PRODUITS :
Description :
Après la préparation des données produits via l'import, le responsable produits/stock effectue le comptage physique et soumet l'inventaire avec les preuves nécessaires. Le Superadmin compare les quantités déclarées et constatées. Un inventaire conforme peut être validé; un écart moyen est mis en attente avec une anomalie orange et un écart important déclenche une alerte rouge. Tant que l'anomalie n'est pas traitée, le système ne crée/synchronise pas le nouveau produit et n'augmente pas le stock entrant. Après traitement, l'anomalie est clôturée et le stock est mis à jour; pour un transfert, le stock source diminue et le stock destination augmente.
```mermaid
flowchart LR
    RESP["👤 Responsable produits / stock"]
    SA["👤 Superadmin"]
    DOL["Dolibarr API"]

    subgraph UC["Inventaire initial"]
        N1(("Consulter les produits préparés"))
        N2(("Effectuer le comptage physique"))
        N3(("Soumettre l'inventaire avec les preuves"))
        N4(("Sélectionner l'entrepôt"))
        N5(("Comparer les quantités et contrôler les écarts"))
        N6(("Valider l'inventaire conforme"))
        N7(("Cliquer « MISE EN ATTENTE » - anomalie orange"))
        N8(("Créer une alerte rouge et bloquer l'opération"))
        N9(("Consulter l'anomalie"))
        N10(("Cliquer « TRAITER »"))
        N11(("Clôturer l'anomalie"))
        N12(("Créer / synchroniser le produit et augmenter le stock entrant"))
        N13(("Diminuer le stock source du transfert"))
        N14(("Augmenter le stock destination du transfert"))
        N15(("Consulter l'historique d'inventaire"))
    end

    RESP --- N1
    RESP --- N2
    RESP --- N3
    RESP --- N4
    RESP --- N15
    SA --- N5
    SA --- N6
    SA --- N7
    SA --- N8
    SA --- N9
    SA --- N10
    SA --- N15
    DOL --- N12

    N2 -.->|<<include>>| N1
    N2 -.->|<<include>>| N3
    N3 -.->|<<include>>| N4
    N6 -.->|<<extend>> Aucun écart| N5
    N7 -.->|<<extend>> Écart moyen| N5
    N8 -.->|<<extend>> Écart important| N5
    N10 -.->|<<include>>| N9
    N10 -.->|<<include>>| N11
    N10 -.->|<<include>>| N12
    N6 -.->|<<include>>| N12
    N13 -.->|<<extend>> Transfert| N12
    N14 -.->|<<extend>> Transfert| N12
```

# GÉNÉRATION ET ACTIVATION DES QR CODES :
Description :
Après l'enregistrement des produits, le système génère les images et codes QR, vérifie les doublons, puis permet l'attribution, l'impression PDF et l'activation en masse. Un QR bloqué suite à une anomalie peut être supprimé ou régénéré pour le produit concerné.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["QR codes"]
        Q1(("Prévisualiser un lot"))
        Q2(("Générer les QR"))
        Q3(("Stocker le code QR"))
        Q4(("Lister les QR"))
        Q5(("Vérifier les doublons"))
        Q6(("Bloquer un QR"))
        Q7(("Générer une alerte"))
        Q8(("Régénérer un QR"))
        Q9(("Activer en masse"))
        Q10(("Imprimer les étiquettes"))
        Q11(("Exporter en PDF"))
        Q12(("Synchroniser la fiche sans QR"))
    end

    SA --> Q1
    SA --> Q4
    SA --> Q9
    SA --> Q10
    SA --> Q8
    Q1 --> Q2
    Q2 --> Q3
    Q3 --> Q5
    Q5 --> Q9
    Q5 --> Q6
    Q6 --> Q7
    Q7 --> SA
    Q9 --> Q12
    Q10 --> Q11
    Q12 --> DOL
```

# CONSULTATION DES PRODUITS, LOTS ET HISTORIQUES :
Description :
Le Superadmin, le responsable entreprise ou l'agent mobile recherche un produit par numéro de série ou numéro de lot, par saisie ou scan. Le système vérifie les données locales et Dolibarr, affiche la fiche, le statut du mouvement, le stock, le QR et la cartographie disponible.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    ENT["👤 Responsable entreprise"]
    AG["👤 Agent terrain"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Fiche produit"]
        P1(("Rechercher par numéro de série"))
        P2(("Rechercher par lot"))
        P3(("Scanner un QR"))
        P4(("Vérifier l'existence"))
        P5(("Afficher la fiche produit"))
        P6(("Afficher les statuts"))
        P7(("Afficher l'historique"))
        P8(("Afficher la localisation"))
    end

    SA --> P1
    SA --> P2
    ENT --> P1
    ENT --> P3
    AG --> P3
    P1 --> P4
    P2 --> P4
    P3 --> P4
    P4 --> SYS
    P4 --> DOL
    P4 --> P5
    P5 --> P6
    P5 --> P7
    P5 --> P8
```

# CONTRÔLE AUTOMATIQUE ET ALERTES D'INVENTAIRE :
Description :
Le responsable produits/stock soumet une réception avec entrepôt, coordonnées GPS et pièces justificatives. Le système vérifie les doublons, quantités négatives, écarts, références inconnues, QR déjà utilisés, dates, preuves et géolocalisation. Le Superadmin examine le résultat : conforme (vert), écart moyen à mettre en attente (orange) ou écart important déclenchant une alerte rouge. Le produit et le stock entrant restent inchangés tant que l'anomalie n'est pas traitée; son traitement clôture l'anomalie et applique le mouvement, avec diminution du stock source et augmentation du stock destination pour un transfert.
```mermaid
flowchart LR
    RESP["👤 Responsable produit / stock"]
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]

    subgraph UC["Contrôle d'inventaire"]
        I1(("Soumettre une réception"))
        I2(("Ajouter des photos"))
        I3(("Récupérer le GPS"))
        I4(("Sélectionner l'entrepôt"))
        I5(("Contrôler les champs"))
        I6(("Détecter les anomalies"))
        I7(("Calculer le score"))
        I8(("Valider le contrôle conforme - vert"))
        I12(("Cliquer « MISE EN ATTENTE » - orange"))
        I13(("Créer une alerte rouge et bloquer"))
        I9(("Conserver l'historique"))
        I10(("Afficher l'anomalie"))
        I11(("Cliquer « TRAITER »"))
        I14(("Clôturer l'anomalie"))
        I15(("Créer le produit et augmenter le stock entrant"))
        I16(("Diminuer le stock source du transfert"))
        I17(("Augmenter le stock destination du transfert"))
    end

    RESP --> I1
    RESP --> I2
    RESP --> I4
    I1 --> I3
    I1 --> I5
    I5 --> I6
    I6 --> I7
    I7 --> I9
    I7 -->|Conforme| I8
    I7 -->|Écart moyen| I12
    I7 -->|Écart important| I13
    I12 --> I10
    I13 --> I10
    I10 --> SA
    SA --> I11
    I11 --> I14
    I8 --> I15
    I14 --> I15
    I15 --> SYS
    I15 -->|Si transfert| I16
    I15 -->|Si transfert| I17
```

# GESTION DES COMMANDES ET RÉSERVATIONS :
Description :
Le système récupère les commandes validées par Dolibarr, affiche le bon de commande et réserve les produits concernés. Les commandes suivent les statuts validée, expédition en cours et délivrée.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Commandes"]
        C1(("Afficher les commandes Dolibarr"))
        C2(("Afficher les commandes validées"))
        C3(("Aperçu du bon de commande"))
        C4(("Synchroniser les commandes"))
        C5(("Réserver les produits"))
        C6(("Suivre la commande"))
        C7(("Changer le statut"))
        C8(("Exporter le bon de commande"))
    end

    SA --> C1
    SA --> C2
    SA --> C3
    SA --> C4
    SA --> C8
    C1 --> DOL
    C2 --> DOL
    C4 --> DOL
    C4 --> SYS
    C4 --> C5
    C5 --> C7
    C6 --> C7
```

# EXPÉDITION ET LIVRAISON DES COMMANDES :
Description :
L'agent PHAOS initie l'expédition puis confirme la livraison avec photos, géolocalisation et horodatage. Dolibarr produit le bon de livraison et met la quantité en brouillon. Le Superadmin arbitre les écarts avant la diminution définitive du stock.
```mermaid
flowchart LR
    AG["👤 Agent PHAOS"]
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Expédition"]
        E1(("Choisir une commande"))
        E2(("Démarrer l'expédition"))
        E3(("Ajouter les preuves"))
        E4(("Confirmer la livraison"))
        E5(("Générer le bon de livraison"))
        E6(("Créer la quantité brouillon"))
        E7(("Comparer les quantités"))
        E8(("Valider la livraison"))
        E9(("Déclarer un écart"))
        E10(("Arbitrer l'anomalie"))
        E11(("Bloquer l'expédition"))
    end

    AG --> E1
    AG --> E2
    AG --> E3
    AG --> E4
    E2 --> E3
    E3 --> SYS
    E4 --> SYS
    SYS --> DOL
    DOL --> E5
    DOL --> E6
    E5 --> E7
    E6 --> E7
    SA --> E7
    SA --> E8
    SA --> E9
    SA --> E10
    E9 --> E10
    E10 --> E11
    E8 --> DOL
```

# ENREGISTREMENT DES VENTES :
Description :
Le revendeur sélectionne les produits vendus, renseigne le montant, le moyen de paiement et les preuves. Après validation du formulaire, le système enregistre automatiquement le paiement comme payé, récupère la position GPS et historise la vente. Dolibarr facture la transaction et le stock est mis à jour. Aucun suivi de recouvrement n'est prévu.
```mermaid
flowchart LR
    REV["👤 Revendeur"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Vente"]
        V1(("Saisir la vente"))
        V2(("Ajouter les produits"))
        V3(("Calculer le montant"))
        V4(("Renseigner le moyen de paiement"))
        V5(("Ajouter les preuves"))
        V6(("Capturer le GPS"))
        V7(("Valider la vente"))
        V8(("Enregistrer le paiement comme payé"))
        V9(("Créer la facture"))
        V10(("Mettre à jour le stock"))
        V11(("Changer le statut produit"))
    end

    REV --> V1
    REV --> V2
    REV --> V4
    REV --> V5
    V1 --> V3
    V3 --> V7
    V5 --> V6
    V6 --> V7
    V7 --> SYS
    V7 --> V8
    SYS --> DOL
    DOL --> V9
    SYS --> V10
    SYS --> V11
```

# DISTRIBUTION GRATUITE OU SUBVENTIONNÉE :
Description :
Le distributeur enregistre une distribution liée à un produit, un ménage, un projet, une région et les responsables de financement. La saisie du prix du produit remis au ménage est requise uniquement pour une distribution subventionnée; son paiement est alors automatiquement marqué comme payé après validation. Pour une distribution gratuite, aucun prix n'est saisi et le paiement est non applicable. Les preuves et coordonnées GPS sont conservées avec l'historique.
```mermaid
flowchart LR
    DIST["👤 Distributeur"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Distribution"]
        D1(("Choisir le canal"))
        D2(("Sélectionner le produit"))
        D3(("Sélectionner le ménage"))
        D4(("Renseigner le projet"))
        D5(("Renseigner la localisation"))
        D6(("Ajouter les preuves"))
        D7(("Capturer le GPS"))
        D8(("Valider la distribution"))
        D9(("Saisir le prix du produit"))
        D10(("Marquer le paiement payé"))
        D14(("Marquer le paiement non applicable"))
        D11(("Diminuer le stock"))
        D12(("Marquer distribué"))
        D13(("Synchroniser Dolibarr"))
    end

    DIST --> D1
    DIST --> D2
    DIST --> D3
    DIST --> D4
    DIST --> D5
    DIST --> D6
    D1 -->|Subventionnée| D9
    D9 --> D8
    D1 -->|Gratuite| D14
    D14 --> D8
    D6 --> D7
    D7 --> D8
    D8 --> SYS
    D8 -->|Canal subventionné| D10
    SYS --> D11
    SYS --> D12
    SYS --> D13
    D13 --> DOL
```

# TRANSFERT ENTRE ENTREPÔTS :
Description :
L'agent entreprise déclare le départ avec photos et GPS, puis confirme la réception. Le système place les unités en transit, crée une quantité de brouillon et compare la quantité reçue à la quantité expédiée. Le Superadmin valide ou arbitre les écarts.
```mermaid
flowchart LR
    AG["👤 Agent entreprise"]
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]

    subgraph UC["Transfert"]
        T1(("Sélectionner les entrepôts"))
        T2(("Sélectionner les produits"))
        T3(("Déclarer le départ"))
        T4(("Ajouter les preuves"))
        T5(("Capturer le GPS"))
        T6(("Passer en transit"))
        T7(("Déclarer la réception"))
        T8(("Scanner les produits reçus"))
        T9(("Créer le brouillon"))
        T10(("Comparer les quantités"))
        T11(("Valider"))
        T12(("Déclarer l'écart"))
        T13(("Arbitrer l'anomalie"))
        T14(("Bloquer le transfert"))
        T15(("Ajuster les stocks"))
    end

    AG --> T1
    AG --> T2
    AG --> T3
    AG --> T4
    AG --> T7
    AG --> T8
    T3 --> T4
    T4 --> T5
    T5 --> T6
    T6 --> SYS
    T7 --> T8
    T8 --> T9
    T9 --> T10
    T10 --> SA
    SA --> T11
    SA --> T12
    SA --> T13
    T13 --> T14
    T11 --> T15
    T13 --> T15
    T15 --> SYS
```

# RETOUR DE PRODUITS :
Description :
Depuis un transfert, une vente ou une distribution, PHAOS, le distributeur ou le revendeur déclare le retour d'un produit. Les preuves, GPS, horodatage et motif sont enregistrés; le système remet le produit en stock et le QR passe à l'état actif ou en stock.
```mermaid
flowchart LR
    AG["👤 PHAOS / Distributeur"]
    REV["👤 Revendeur"]
    SYS["Système PHAOS"]

    subgraph UC["Retour"]
        R1(("Choisir le canal retour"))
        R2(("Identifier le produit"))
        R3(("Saisir le motif"))
        R4(("Ajouter les preuves"))
        R5(("Capturer le GPS"))
        R6(("Valider le retour"))
        R7(("Historiser le mouvement"))
        R8(("Remettre en stock"))
        R9(("Réactiver le QR"))
    end

    AG --> R1
    REV --> R1
    R1 --> R2
    R2 --> R3
    R3 --> R4
    R4 --> R5
    R5 --> R6
    R6 --> SYS
    SYS --> R7
    SYS --> R8
    SYS --> R9
```

# REBUT ET FIN DE VIE DES PRODUITS :
Description :
PHAOS ou un distributeur déclare un rebut à partir d'un transfert, d'une vente ou d'une distribution. Le système conserve les preuves, diminue le stock disponible et verrouille définitivement le produit ainsi que son QR.
```mermaid
flowchart LR
    AG["👤 PHAOS / Distributeur"]
    SA["👤 Superadmin"]
    SYS["Système PHAOS"]

    subgraph UC["Rebut"]
        RF1(("Choisir le canal rebut"))
        RF2(("Identifier le produit"))
        RF3(("Saisir le motif"))
        RF4(("Ajouter les preuves"))
        RF5(("Capturer le GPS"))
        RF6(("Valider le rebut"))
        RF7(("Historiser le mouvement"))
        RF8(("Diminuer le stock"))
        RF9(("Marquer reformé"))
        RF10(("Bloquer le QR"))
    end

    AG --> RF1
    SA --> RF6
    RF1 --> RF2
    RF2 --> RF3
    RF3 --> RF4
    RF4 --> RF5
    RF5 --> RF6
    RF6 --> SYS
    SYS --> RF7
    SYS --> RF8
    SYS --> RF9
    SYS --> RF10
```

# GARANTIE ET SUIVI D'USAGE / SAV :
Description :
Après la distribution ou la vente, une garantie d'un mois est activée pour le bénéficiaire. PHAOS ou le distributeur réalise le suivi d'usage, la sensibilisation, l'incident ou l'appréciation. Le Superadmin vérifie la garantie et peut décider d'un retour ou d'un rebut.
```mermaid
flowchart LR
    AG["👤 PHAOS / Distributeur"]
    SA["👤 Superadmin"]
    MEN["👤 Ménage bénéficiaire"]
    SYS["Système PHAOS"]

    subgraph UC["Garantie et SAV"]
        G1(("Activer la garantie"))
        G2(("Afficher le pourcentage de garantie"))
        G3(("Créer le suivi d'usage"))
        G4(("Sélectionner utilisation"))
        G5(("Sélectionner incident"))
        G6(("Noter la satisfaction"))
        G7(("Capturer le GPS"))
        G8(("Valider le suivi"))
        G9(("Vérifier la garantie"))
        G10(("Déclencher un retour"))
        G11(("Déclencher un rebut"))
    end

    MEN --> G6
    AG --> G3
    AG --> G4
    AG --> G5
    AG --> G6
    AG --> G7
    G1 --> SYS
    G1 --> G2
    G2 --> SA
    G3 --> G8
    G7 --> G8
    G8 --> SYS
    SYS --> G9
    G9 --> SA
    SA --> G10
    SA --> G11
```

# TABLEAU DE BORD, KPI ET CARTOGRAPHIE :
Description :
Le système agrège les mouvements, statuts, stocks, distributions, ventes, livraisons, anomalies, bénéficiaires et organisations. Les tableaux de bord affichent des indicateurs, cartes, graphiques temporels et comparaisons adaptées au Superadmin, au responsable entreprise, au bailleur et au ministère.
```mermaid
flowchart LR
    SA["👤 Superadmin"]
    ENT["👤 Responsable entreprise"]
    INST["👤 Bailleur / Ministère"]
    SYS["Système PHAOS"]
    DOL["Dolibarr API"]

    subgraph UC["Tableaux de bord"]
        K1(("Calculer les KPI"))
        K2(("Afficher les cartes"))
        K3(("Afficher les courbes mensuelles"))
        K4(("Afficher les barres d'activité"))
        K5(("Comparer les entreprises"))
        K6(("Afficher les régions couvertes"))
        K7(("Filtrer les interventions"))
        K8(("Suivre les anomalies"))
        K9(("Suivre les stocks"))
        K10(("Afficher les points de vente"))
        K11(("Afficher les distributions"))
        K12(("Exporter les données"))
    end

    SA --> K1
    SA --> K5
    SA --> K8
    ENT --> K2
    ENT --> K9
    ENT --> K10
    INST --> K6
    INST --> K7
    INST --> K11
    SYS --> K1
    SYS --> K2
    SYS --> K3
    SYS --> K4
    SYS --> K5
    K1 --> K12
    DOL --> K1
```