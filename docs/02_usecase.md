---

# Module 1 : Gestion des comptes, rôles et authentification

Extrait de code

```mermaid
flowchart LR
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))
    DL((Dolibarr API))
    USR((Utilisateurs))

    UC1([Créer un compte entreprise / bailleur])
    UC2([Synchroniser Tiers / Clients Dolibarr])
    UC3([Vérifier champs obligatoires])
    UC4([Générer et hacher mot de passe JWT + bcrypt])
    UC5([Copier mot de passe généré])
    UC6([Se connecter identifiant + mdp])
    UC7([Vérifier identifiants et rediriger selon rôle])

    SA --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> DL
    UC1 -.->|"<<include>>"| UC3
    UC3 --> PH
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
    UC4 --> UC5
    UC5 --> SA

    USR --> UC6
    UC6 -.->|"<<include>>"| UC7
    UC7 --> PH
```

---

# Module 2 : Importation et structuration des produits / lots (Excel)
Extrait de code
```mermaid
flowchart LR
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))

    UC1([Importer fichier Excel produits])
    UC2([Enregistrer historique des uploads])
    UC3([Mapper données et générer n° série et n° lot])
    UC4([Exécuter contrôle automatique])
    UC5([Relire et modifier une ligne du tableau])
    UC6([Sauvegarder localement le tableau])

    SA --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<include>>"| UC3
    UC3 --> PH
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
    UC4 --> UC5
    UC5 --> SA
    UC5 --> UC6
    UC6 --> PH
```

---

# Module 3 : Génération et synchronisation des QR codes
Extrait de code
```mermaid
flowchart LR
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))
    DL((Dolibarr API))

    UC1([Générer QR codes image + code via API QR])
    UC2([Enregistrer QR codes en base PHAOS statut non-attribué])
    UC3([Envoyer fiche produit sans QR code vers Dolibarr])
    UC4([Imprimer / exporter planche PDF des QR codes])

    PH --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<include>>"| UC3
    UC3 --> DL
    SA --> UC4
    UC4 --> PH
```

---

# Module 4 : Attribution, activation en masse et gestion des doublons QR
Extrait de code
```mermaid
flowchart LR
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))

    UC1([Activer en masse QR codes non-attribués])
    UC2([Vérifier statut et détecter doublons QR])
    UC3([Bloquer QR code et créer alerte grave rouge])
    UC4([Régénérer QR code pour produit ciblé])
    UC5([Activer QR code et passer produit en stock/disponible])

    SA --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<extend>>"| UC3
    UC3 --> PH
    UC3 --> UC4
    UC4 --> SA
    UC4 --> UC1
    UC2 -.->|"<<extend>>"| UC5
    UC5 --> PH
```

---

# Module 5 : Inventaire de réception et contrôle automatique / scoring de risque
Extrait de code
```mermaid
flowchart LR
    ST((Responsable Produit/Stock Mobile))
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))

    UC1([Saisir inventaire réception + photos + entrepôt + GPS])
    UC2([Contrôler champs, notifier et historiser inventaire])
    UC3([Exécuter contrôle automatique et scoring de risque])
    UC4([Classer conforme vert / mineur orange / majeur rouge])
    UC5([Traiter anomalie et enregistrer historique réglé])

    ST --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<include>>"| UC3
    UC3 --> PH
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
    SA --> UC5
    UC5 --> PH
```

---

# Module 6 : Consultation et suivi des fiches produits
Extrait de code
```mermaid
flowchart LR
    SA((Superadmin Web))
    EN((Responsable Entreprise Web/Mobile))
    PH((SYSTEME PHAOS))
    DL((Dolibarr API))

    UC1([Rechercher produit par n° série ou scan QR])
    UC2([Vérifier existence et récupérer fiche produit Dolibarr])
    UC3([Consulter fiche produit + mouvements + carte PDV + bénéficiaires])

    SA --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 --> DL
    EN --> UC3
    UC3 -.->|"<<include>>"| UC2
    UC3 --> PH
```

---

# Module 7 : Distribution terrain (gratuite et subventionnée)
Extrait de code
```mermaid
flowchart LR
    AG((Agent Terrain Distributeur Mobile))
    PH((SYSTEME PHAOS))

    UC1([Enregistrer distribution gratuite])
    UC2([Enregistrer distribution subventionnée avec prix et paiement])
    UC3([Capturer GPS auto, photos et horodater])
    UC4([Décrémenter stock et passer QR / produit en distribué])

    AG --> UC1
    AG --> UC2
    UC1 -.->|"<<include>>"| UC3
    UC2 -.->|"<<include>>"| UC3
    UC3 --> PH
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
```

---

# Module 8 : Transfert de stock (expédition, réception et traitement des anomalies)
```mermaid
flowchart LR
    AG((Agent Terrain Entreprise Mobile))
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))

    UC1([Déclarer début de transfert + photos + GPS auto])
    UC2([Passer produit/stock en cours de transfert et afficher unités en transit])
    UC3([Déclarer réception transfert + photos + GPS auto])
    UC4([Mettre quantité à déduire en brouillon])
    UC5([Vérifier cohérence stock reçu vs brouillon])
    UC6([Valider transfert et ajuster stocks source et destination])
    UC7([Créer anomalie écart de stock et lancer contrôle auto])
    UC8([Traiter anomalie et ajuster stocks])
    UC9([Bloquer action et passer transfert en bloqué])

    AG --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    AG --> UC3
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
    UC4 --> UC5
    UC5 --> SA
    UC5 -.->|"<<extend>>"| UC6
    UC6 --> PH
    UC5 -.->|"<<extend>>"| UC7
    UC7 --> PH
    UC7 -.->|"<<extend>>"| UC8
    UC8 --> SA
    UC8 --> PH
    UC7 -.->|"<<extend>>"| UC9
    UC9 --> PH
```

