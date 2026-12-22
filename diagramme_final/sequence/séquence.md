# GESTION DES COMPTES, ACCÈS ET RÔLES :
## Description :
Le Superadmin crée les comptes et organisations, attribue les rôles et valide ou rejette les comptes institutionnels. PHAOS conserve les informations et synchronise les tiers concernés avec Dolibarr.
```mermaid
sequenceDiagram
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    SA->>SYS: Saisir compte, organisation et rôle
    SYS->>SYS: Valider les champs
    alt Tiers institutionnel ou entreprise
        SYS->>DOL: Créer ou rechercher le tiers
        DOL-->>SYS: Retourner l'identifiant tiers
    end
    SYS->>SYS: Générer les identifiants d'activation
    SYS->>DB: Enregistrer utilisateur, organisation et rôle
    DB-->>SYS: Confirmer l'enregistrement
    SYS-->>SA: Afficher la confirmation et les identifiants
    opt Validation institutionnelle
        SA->>SYS: Valider ou rejeter le compte
        SYS->>DB: Enregistrer la décision
        SYS-->>SA: Confirmer la décision
    end
```

# CONNEXION ET GESTION DES SESSIONS :
## Description :
L'utilisateur s'authentifie auprès de PHAOS, qui vérifie son compte et ses droits avant de créer une session et de retourner les jetons d'accès.
```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    U->>SYS: Envoyer nom d'utilisateur et mot de passe
    SYS->>DB: Rechercher compte, rôle et hash
    DB-->>SYS: Retourner les données du compte
    SYS->>SYS: Vérifier mot de passe, statut et permissions
    alt Connexion autorisée
        SYS->>DB: Créer la session
        SYS->>SYS: Générer les jetons JWT
        SYS-->>U: Retourner jetons et tableau de bord autorisé
    else Identifiants invalides ou compte bloqué
        SYS-->>U: Refuser la connexion
    end
    opt Changement de mot de passe
        U->>SYS: Demander le changement
        SYS->>DB: Enregistrer le nouveau hash
        SYS-->>U: Confirmer le changement
    end
    opt Déconnexion
        U->>SYS: Demander la déconnexion
        SYS->>DB: Révoquer la session
        SYS-->>U: Confirmer la déconnexion
    end
```

# GESTION DES ABONNEMENTS :
## Description :
PHAOS crée et calcule les abonnements des organisations éligibles. Les utilisateurs consultent leur statut; le Superadmin peut renouveler, suspendre ou réactiver un abonnement.
```mermaid
sequenceDiagram
    actor SA as Superadmin
    actor U as Responsable / Bailleur / Ministère
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    opt Création d'un compte éligible
        SYS->>DB: Créer l'abonnement actif
        SYS->>SYS: Calculer l'échéance de 30 jours
    end
    U->>SYS: Consulter l'abonnement
    SYS->>DB: Lire statut, dates et pourcentage
    DB-->>SYS: Retourner les données
    SYS->>SYS: Calculer le pourcentage et vérifier l'expiration
    alt Abonnement actif
        SYS-->>U: Afficher le statut et le pourcentage restant
    else Abonnement expiré ou suspendu
        SYS->>DB: Enregistrer le statut actualisé
        SYS-->>U: Bloquer les fonctionnalités réservées
    end
    opt Action administrative
        SA->>SYS: Renouveler, suspendre ou réactiver
        SYS->>DB: Mettre à jour statut et dates
        SYS-->>SA: Confirmer le nouvel état
    end
```

# GESTION DES ORGANISATIONS, PROJETS ET ENTREPÔTS :
## Description :
Le Superadmin gère les organisations et entrepôts; les projets sont associés aux régions et institutions concernées. PHAOS conserve les associations, localisations et données de stock.
```mermaid
sequenceDiagram
    actor SA as Superadmin
    actor INST as Ministère / Bailleur
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    alt Gestion d'organisation
        SA->>SYS: Créer ou modifier une organisation et ses profils
        SYS->>DB: Enregistrer type et informations
    else Gestion de projet
        INST->>SYS: Saisir le projet et les régions
        SYS->>DB: Vérifier institutions et enregistrer le projet
    else Gestion d'entrepôt
        SA->>SYS: Saisir entrepôt, localisation et organisations
        SYS->>DB: Enregistrer l'entrepôt et ses associations
    end
    DB-->>SYS: Confirmer l'opération
    SYS-->>SA: Afficher la confirmation
    opt Consultation du stock
        SA->>SYS: Demander le stock d'un entrepôt
        SYS->>DB: Lire produits, stock disponible et transit
        DB-->>SYS: Retourner les quantités
        SYS-->>SA: Afficher le stock
    end
```

# IMPORTATION GLOBALE DES DONNÉES :
## Description :
Le Superadmin importe les produits, ménages ou clients institutionnels depuis un fichier; les commandes validées sont récupérées depuis Dolibarr. PHAOS contrôle et enregistre chaque catégorie selon son parcours.
```mermaid
sequenceDiagram
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    SA->>SYS: Choisir la catégorie d'import
    alt Produits
        SA->>SYS: Envoyer Excel / CSV
        SYS->>SYS: Analyser et prévisualiser les lignes
        SYS-->>SA: Afficher les erreurs
        opt Correction
            SA->>SYS: Corriger une ligne
            SYS->>SYS: Revalider
        end
        SYS->>SYS: Générer références série et lot
        SYS->>DB: Enregistrer brouillon et historique
    else Ménages
        SA->>SYS: Envoyer le fichier des ménages
        SYS->>SYS: Analyser et contrôler les lignes
        SYS->>DB: Enregistrer ménages valides et historique
    else Clients institutionnels
        SA->>SYS: Envoyer fichier et choisir le type client
        SYS->>SYS: Analyser et contrôler les comptes
        SYS->>DB: Créer organisations et comptes
        SYS->>DOL: Synchroniser les tiers
        DOL-->>SYS: Retourner les identifiants tiers
        SYS->>DB: Enregistrer les références Dolibarr
    else Commandes validées
        SA->>SYS: Demander les commandes validées
        SYS->>DOL: Lire les commandes
        DOL-->>SYS: Retourner commandes et lignes
        SYS->>DB: Synchroniser les commandes localement
    end
    SYS-->>SA: Afficher le résultat
```

# INVENTAIRE INITIAL DES PRODUITS :
## Description :
Le responsable produits/stock effectue le comptage et soumet l'inventaire. Le Superadmin contrôle les écarts; après validation ou traitement, PHAOS applique les quantités et synchronise les produits concernés.
```mermaid
sequenceDiagram
    actor RESP as Responsable produits / stock
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    RESP->>SYS: Consulter les produits préparés
    SYS->>DB: Charger le brouillon
    DB-->>SYS: Retourner produits et quantités attendues
    SYS-->>RESP: Afficher l'inventaire
    RESP->>SYS: Soumettre comptage, entrepôt et preuves
    SYS->>DB: Enregistrer sans mouvement de stock
    SYS-->>SA: Notifier le contrôle requis
    SA->>SYS: Comparer quantités attendues et constatées
    SYS->>SYS: Calculer l'écart et sa gravité
    alt Aucun écart
        SA->>SYS: Valider l'inventaire
        SYS->>DB: Créer le produit et augmenter le stock entrant
        SYS->>DOL: Synchroniser la fiche produit
        DOL-->>SYS: Confirmer la synchronisation
    else Écart moyen
        SA->>SYS: Cliquer « MISE EN ATTENTE »
        SYS->>DB: Enregistrer anomalie orange sans modifier produit ni stock
    else Écart important
        SYS->>DB: Créer alerte rouge et bloquer l'opération
        SYS-->>SA: Notifier l'alerte
    end
    opt Anomalie à traiter
        SA->>SYS: Consulter l'anomalie et cliquer « TRAITER »
        SYS->>DB: Clôturer l'anomalie
        alt Réception de produits
            SYS->>DB: Créer le produit et augmenter le stock entrant
            SYS->>DOL: Synchroniser la fiche produit
            DOL-->>SYS: Confirmer la synchronisation
        else Transfert
            SYS->>DB: Diminuer le stock source
            SYS->>DB: Augmenter le stock destination
        end
        SYS-->>SA: Confirmer le traitement
    end
```

# GÉNÉRATION ET ACTIVATION DES QR CODES :
## Description :
PHAOS génère et stocke les QR des produits, détecte les doublons, puis permet au Superadmin de les activer et d'imprimer les étiquettes. Dolibarr reçoit les fiches produit sans les données QR.
```mermaid
sequenceDiagram
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    SA->>SYS: Prévisualiser ou générer un lot
    SYS->>DB: Charger les produits à étiqueter
    DB-->>SYS: Retourner les références
    loop Chaque produit
        SYS->>SYS: Générer code et image QR
        SYS->>DB: Enregistrer QR et association produit
    end
    SYS->>DOL: Synchroniser les fiches sans QR
    DOL-->>SYS: Confirmer la réception
    SYS-->>SA: Afficher la liste des QR
    opt Impression
        SA->>SYS: Demander les étiquettes PDF
        SYS->>DB: Charger les images QR
        SYS-->>SA: Fournir le PDF
    end
    SA->>SYS: Activer le lot
    SYS->>DB: Vérifier les doublons
    alt Aucun doublon
        SYS->>DB: Attribuer et activer les QR
        SYS->>DB: Initialiser le statut des produits
        SYS-->>SA: Confirmer l'activation
    else Doublon détecté
        SYS->>DB: Bloquer le QR et créer une alerte
        SYS-->>SA: Signaler le QR bloqué
        SA->>SYS: Demander la régénération du QR
        SYS->>DB: Enregistrer le nouveau QR
        SYS-->>SA: Confirmer la régénération
    end
```

# CONSULTATION DES PRODUITS, LOTS ET HISTORIQUES :
## Description :
L'utilisateur recherche un produit par référence ou scanne son QR. PHAOS vérifie les informations locales et Dolibarr puis retourne la fiche, l'historique et la localisation disponible.
```mermaid
sequenceDiagram
    actor U as Utilisateur autorisé
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    alt Recherche par numéro de série ou lot
        U->>SYS: Saisir la référence
    else Scan
        U->>SYS: Scanner le QR
        SYS->>DB: Résoudre le code QR
        DB-->>SYS: Retourner la référence produit
    end
    SYS->>DB: Charger produit, statut et historique
    DB-->>SYS: Retourner les données locales
    SYS->>DOL: Rechercher la fiche produit synchronisée
    DOL-->>SYS: Retourner les données Dolibarr
    SYS-->>U: Afficher fiche, statut et historique
    opt Localisation disponible
        SYS->>DB: Charger la position ou le point de vente
        DB-->>SYS: Retourner les coordonnées
        SYS-->>U: Afficher la cartographie
    end
```

# CONTRÔLE AUTOMATIQUE ET ALERTES D'INVENTAIRE :
## Description :
Le responsable produits/stock soumet une réception avec preuves et géolocalisation. PHAOS contrôle les données, puis le Superadmin valide un contrôle conforme ou traite l'anomalie avant toute mise à jour du stock.
```mermaid
sequenceDiagram
    actor RESP as Responsable produits / stock
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    RESP->>SYS: Soumettre réception et entrepôt
    RESP->>SYS: Joindre les preuves
    SYS->>SYS: Récupérer et vérifier la géolocalisation
    SYS->>SYS: Valider champs et pièces
    SYS->>DB: Charger produits, QR et stock concernés
    DB-->>SYS: Retourner les données de référence
    SYS->>SYS: Contrôler doublons, quantités, dates et références
    SYS->>SYS: Calculer le score de risque
    SYS->>DB: Enregistrer contrôle et historique
    SYS-->>SA: Présenter le résultat
    alt Conforme - vert
        SA->>SYS: Valider le contrôle
        SYS->>DB: Enregistrer le produit et augmenter le stock entrant
    else Écart moyen - orange
        SA->>SYS: Cliquer « MISE EN ATTENTE »
        SYS->>DB: Enregistrer anomalie sans modifier produit ni stock
        SA->>SYS: Cliquer « TRAITER » après vérification
        SYS->>DB: Clôturer anomalie et appliquer le mouvement
    else Écart important - rouge
        SYS->>DB: Créer alerte et bloquer le mouvement
        SYS-->>SA: Notifier l'alerte
        SA->>SYS: Cliquer « TRAITER » après vérification
        SYS->>DB: Clôturer alerte et appliquer le mouvement validé
    end
    opt Mouvement traité = transfert
        SYS->>DB: Diminuer le stock source
        SYS->>DB: Augmenter le stock destination
    end
    SYS-->>RESP: Retourner le statut
```

# GESTION DES COMMANDES ET RÉSERVATIONS :
## Description :
Le Superadmin consulte les commandes validées de Dolibarr et demande leur synchronisation. PHAOS conserve les commandes localement, réserve les produits concernés et permet l'export du bon de commande.
```mermaid
sequenceDiagram
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    SA->>SYS: Lister les commandes validées
    SYS->>DOL: Rechercher les commandes validées
    DOL-->>SYS: Retourner les commandes
    SYS-->>SA: Afficher les commandes disponibles
    SA->>SYS: Sélectionner une commande à synchroniser
    SYS->>DOL: Lire détails et lignes de commande
    DOL-->>SYS: Retourner articles et quantités
    SYS->>DB: Enregistrer commande et lignes
    SYS->>DB: Réserver les produits concernés
    DB-->>SYS: Confirmer la réservation
    SYS-->>SA: Afficher le statut et le bon
    opt Export du bon de commande
        SA->>SYS: Demander l'export
        SYS->>DB: Charger les données de commande
        SYS-->>SA: Fournir le fichier
    end
```

# EXPÉDITION ET LIVRAISON DES COMMANDES :
## Description :
L'agent PHAOS déclare le départ et la livraison avec preuves et GPS. Dolibarr prépare le bon et la quantité en brouillon; le Superadmin valide ou arbitre les écarts avant le mouvement définitif de stock.
```mermaid
sequenceDiagram
    actor AG as Agent PHAOS
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    AG->>SYS: Choisir une commande prête
    SYS->>DB: Vérifier commande et produits réservés
    DB-->>SYS: Retourner les données de commande
    AG->>SYS: Déclarer le départ avec photos
    SYS->>SYS: Capturer GPS et horodater le départ
    SYS->>DOL: Transmettre le début d'expédition
    DOL-->>SYS: Confirmer le statut en cours
    SYS->>DB: Enregistrer l'expédition et le transit
    AG->>SYS: Confirmer livraison avec preuves
    SYS->>SYS: Capturer GPS et horodater la livraison
    SYS->>DOL: Transmettre la livraison
    DOL->>DOL: Générer le bon et le brouillon de stock
    DOL-->>SYS: Retourner bon et quantité brouillon
    SYS-->>SA: Présenter les quantités à comparer
    alt Quantités cohérentes
        SA->>SYS: Valider la livraison
        SYS->>DOL: Confirmer le bon
        DOL-->>SYS: Confirmer la diminution du stock
    else Écart constaté
        SA->>SYS: Déclarer l'anomalie de livraison
        SYS->>DB: Enregistrer anomalie et alerte
        SA->>SYS: Traiter ou bloquer l'expédition
        alt Anomalie traitée
            SYS->>DOL: Valider le mouvement de stock
            DOL-->>SYS: Confirmer la mise à jour
        else Anomalie non traitée
            SYS->>DB: Bloquer l'expédition
        end
    end
    SYS-->>SA: Afficher le statut final
```

# ENREGISTREMENT DES VENTES :
## Description :
Le revendeur soumet le formulaire avec les produits, prix, mode de paiement et preuves. Après validation, PHAOS marque automatiquement le paiement comme payé, enregistre la vente et synchronise facture et stock.
```mermaid
sequenceDiagram
    actor REV as Revendeur
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    REV->>SYS: Saisir produits, prix et moyen de paiement
    SYS->>DB: Vérifier produits et disponibilité
    DB-->>SYS: Retourner les données produits
    REV->>SYS: Ajouter preuves et valider la vente
    SYS->>SYS: Capturer position et horodater
    SYS->>SYS: Calculer total et marquer payé
    SYS->>DB: Enregistrer vente et historique
    SYS->>DOL: Synchroniser la vente et demander facture
    DOL->>DOL: Créer facture et mettre à jour le stock
    DOL-->>SYS: Confirmer facture et mouvement
    SYS->>DB: Mettre à jour le statut vendu
    SYS-->>REV: Confirmer l'enregistrement
```

# DISTRIBUTION GRATUITE OU SUBVENTIONNÉE :
## Description :
Le distributeur soumet une distribution associée à un produit et un ménage. Le prix est requis uniquement pour le canal subventionné et son paiement est marqué payé après validation; le canal gratuit n'a pas de prix et son paiement est non applicable.
```mermaid
sequenceDiagram
    actor DIST as Distributeur
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    DIST->>SYS: Choisir le canal
    DIST->>SYS: Sélectionner produit, ménage et projet
    DIST->>SYS: Renseigner localisation et preuves
    SYS->>SYS: Capturer GPS et horodater
    alt Distribution subventionnée
        DIST->>SYS: Saisir le prix remis au ménage
        SYS->>SYS: Vérifier le prix
    else Distribution gratuite
        SYS->>SYS: Définir paiement non applicable sans prix
    end
    DIST->>SYS: Valider le formulaire
    SYS->>DB: Vérifier produit, ménage et projet
    DB-->>SYS: Confirmer les données
    opt Canal subventionné
        SYS->>DB: Enregistrer paiement comme payé
    end
    SYS->>DB: Enregistrer distribution et historique
    SYS->>DB: Diminuer stock et marquer distribué
    SYS->>DOL: Synchroniser la distribution
    DOL-->>SYS: Confirmer la synchronisation
    SYS-->>DIST: Confirmer l'enregistrement
```

# TRANSFERT ENTRE ENTREPÔTS :
## Description :
L'agent entreprise déclare le départ et la réception. PHAOS suit le transit, compare les quantités et applique les stocks source et destination après validation ou traitement de l'anomalie.
```mermaid
sequenceDiagram
    actor AG as Agent entreprise
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    AG->>SYS: Choisir entrepôts et produits
    SYS->>DB: Vérifier disponibilité et éligibilité
    DB-->>SYS: Confirmer produits et quantités
    AG->>SYS: Déclarer le départ avec photos
    SYS->>SYS: Capturer GPS et horodater
    SYS->>DB: Enregistrer transfert et unités en transit
    AG->>SYS: Déclarer la réception et scanner les produits
    SYS->>SYS: Capturer GPS et comparer les quantités
    SYS->>DB: Enregistrer réception en brouillon
    SYS-->>SA: Présenter quantités expédiées et reçues
    alt Quantités conformes
        SA->>SYS: Valider le transfert
        SYS->>DB: Diminuer stock source
        SYS->>DB: Augmenter stock destination
        SYS->>DB: Marquer transfert validé
    else Écart constaté
        SA->>SYS: Déclarer et arbitrer l'anomalie
        SYS->>DB: Créer alerte et conserver le transfert en attente
        alt Anomalie régularisée
            SA->>SYS: Traiter et valider la régularisation
            SYS->>DB: Clôturer anomalie et ajuster les deux stocks
        else Transfert bloqué
            SA->>SYS: Bloquer le transfert
            SYS->>DB: Verrouiller les produits et maintenir l'alerte
        end
    end
    SYS-->>AG: Retourner le statut du transfert
```

# RETOUR DE PRODUITS :
## Description :
PHAOS, le distributeur ou le revendeur déclare un retour avec motif, preuves et localisation. Après validation, le système historise le retour et remet le produit en stock.
```mermaid
sequenceDiagram
    actor RET as PHAOS / Distributeur / Revendeur
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    RET->>SYS: Choisir retour et identifier le produit
    SYS->>DB: Vérifier produit et mouvement d'origine
    DB-->>SYS: Retourner les informations du produit
    RET->>SYS: Saisir motif, preuves et valider
    SYS->>SYS: Capturer localisation et horodater
    SYS->>DB: Enregistrer le retour et son historique
    SYS->>DB: Réintégrer le produit dans le stock
    SYS->>DB: Actualiser le statut du QR
    SYS-->>RET: Confirmer le retour
```

# REBUT ET FIN DE VIE DES PRODUITS :
## Description :
PHAOS ou un distributeur déclare un rebut avec son motif et ses preuves. Le système historise le mouvement, diminue le stock et bloque le produit ainsi que son QR.
```mermaid
sequenceDiagram
    actor AG as PHAOS / Distributeur
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    AG->>SYS: Choisir le rebut et identifier le produit
    SYS->>DB: Vérifier produit et statut
    DB-->>SYS: Retourner les données du produit
    AG->>SYS: Saisir le motif et joindre les preuves
    SYS->>SYS: Capturer localisation et horodater
    AG->>SYS: Valider le formulaire
    SYS->>DB: Enregistrer le mouvement de rebut
    SYS->>DB: Diminuer le stock disponible
    SYS->>DB: Marquer réformé et bloquer le QR
    SYS-->>AG: Confirmer le rebut
```

# GARANTIE ET SUIVI D'USAGE / SAV :
## Description :
PHAOS active la garantie d'un mois après réception par le bénéficiaire. L'agent terrain enregistre le suivi d'usage; le Superadmin vérifie la garantie et peut déclencher un retour ou un rebut.
```mermaid
sequenceDiagram
    actor AG as PHAOS / Distributeur
    actor SA as Superadmin
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    SYS->>DB: Enregistrer la réception chez le bénéficiaire
    SYS->>DB: Activer la garantie d'un mois
    SA->>SYS: Consulter les garanties
    SYS->>DB: Lire dates et pourcentages restants
    DB-->>SYS: Retourner les garanties
    SYS-->>SA: Afficher la liste
    AG->>SYS: Créer un suivi d'usage
    AG->>SYS: Choisir ménage, usage ou incident
    AG->>SYS: Renseigner sensibilisation et satisfaction
    SYS->>SYS: Capturer GPS et horodater
    AG->>SYS: Valider le suivi
    SYS->>DB: Enregistrer suivi et historique
    SYS-->>SA: Signaler le suivi
    SA->>SYS: Vérifier garantie et dossier
    alt Retour nécessaire
        SA->>SYS: Déclencher un retour
        SYS->>DB: Enregistrer le retour SAV
    else Rebut nécessaire
        SA->>SYS: Déclencher un rebut
        SYS->>DB: Enregistrer le rebut SAV
    else Aucun mouvement
        SYS-->>SA: Conserver le suivi sans mouvement de stock
    end
```

# TABLEAU DE BORD, KPI ET CARTOGRAPHIE :
## Description :
PHAOS agrège les mouvements, stocks, organisations et bénéficiaires, puis affiche les indicateurs, graphiques et cartes autorisés selon le rôle et les filtres choisis.
```mermaid
sequenceDiagram
    actor U as Utilisateur autorisé
    participant SYS as Système PHAOS
    database DB as Base PHAOS
    participant DOL as Dolibarr API
    U->>SYS: Ouvrir le tableau de bord et choisir les filtres
    SYS->>SYS: Vérifier le rôle et le périmètre d'accès
    SYS->>DB: Charger stocks, mouvements, bénéficiaires et anomalies
    DB-->>SYS: Retourner les données PHAOS
    opt Données Dolibarr nécessaires
        SYS->>DOL: Lire commandes ou stocks synchronisés
        DOL-->>SYS: Retourner les données Dolibarr
    end
    SYS->>SYS: Calculer KPI et agréger les séries
    SYS->>SYS: Appliquer filtres et préparer la cartographie
    SYS-->>U: Afficher indicateurs, graphiques et cartes
    opt Export autorisé
        U->>SYS: Demander un export
        SYS->>DB: Charger les données filtrées
        SYS-->>U: Fournir le fichier exporté
    end
```