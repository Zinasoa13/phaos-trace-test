# Module 1 : Gestion des abonnements (1 mois) et contrôle d'accès client

Extrait de code

```mermaid
flowchart LR
    SA((Superadmin Web))
    CL((Clients Abonnés Entreprise / Bailleur / Ministère))
    PH((SYSTEME PHAOS))

    UC1([Activer abonnement statut Actif à la création du compte])
    UC2([Calculer % d'abonnement restant sur 1 mois visible Admin])
    UC3([Vérifier si l'abonnement du compte est actif])
    UC4([Accéder au dashboard / scan / carte PDV])
    UC5([Bloquer l'interface client si abonnement inactif])
    UC6([Réactiver l'abonnement via bouton Activer])

    SA --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    CL --> UC3
    UC3 --> PH
    UC3 -.->|"<<extend>>"| UC4
    UC3 -.->|"<<extend>>"| UC5
    UC5 --> CL
    SA --> UC6
    UC6 --> PH
```

---

# Module 2 : Commande et expédition / livraison (avec Dolibarr)
Extrait de code
```mermaid
flowchart LR
    SA((Superadmin Web))
    AG((Agent Terrain PHAOS Mobile))
    PH((SYSTEME PHAOS))
    DL((Dolibarr API))

    UC1([Saisir commande validée et générer bon de commande])
    UC2([Réserver produit et QR code statut réservé])
    UC3([Déclarer début d'expédition + photos + GPS auto])
    UC4([Passer commande en cours d'expédition et afficher unités en transit])
    UC5([Déclarer livraison + photos + GPS auto])
    UC6([Passer commande délivrée, générer BL et mettre brouillon déduction])
    UC7([Vérifier cohérence stock livré BL vs brouillon])
    UC8([Valider livraison et diminuer stock automatiquement])
    UC9([Créer anomalie écart de stock, lancer contrôle auto et alerter])
    UC10([Traiter anomalie et diminuer stock])
    UC11([Bloquer action et passer expédition en bloqué])

    SA --> UC1
    UC1 --> DL
    UC1 -.->|"<<include>>"| UC2
    UC2 --> DL

    AG --> UC3
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
    UC4 --> DL

    AG --> UC5
    UC5 -.->|"<<include>>"| UC6
    UC6 --> DL
    UC6 --> PH

    UC6 --> UC7
    UC7 --> SA
    UC7 -.->|"<<extend>>"| UC8
    UC8 --> DL
    UC7 -.->|"<<extend>>"| UC9
    UC9 --> PH
    UC9 -.->|"<<extend>>"| UC10
    UC10 --> SA
    UC10 --> DL
    UC9 -.->|"<<extend>>"| UC11
    UC11 --> PH
```

---

# Module 3 : Vente terrain (Revendeur) et synchronisation facturation / fiche produit
Extrait de code
```mermaid
flowchart LR
    AG((Agent Terrain Revendeur Mobile))
    PH((SYSTEME PHAOS))
    DL((Dolibarr API))

    UC1([Saisir formulaire de vente + prix + preuves / photos])
    UC2([Capturer GPS auto, horodater et marquer paiement payé])
    UC3([Diminuer stock et passer QR code et produit en vendu])
    UC4([Créer facture et synchroniser infos vers fiche produit Dolibarr])

    AG --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<include>>"| UC3
    UC3 --> DL
    UC3 --> PH
    UC3 -.->|"<<include>>"| UC4
    UC4 --> DL
```

---

# Module 4 : Retour produit / stock
Extrait de code
```mermaid
flowchart LR
    AG((Agent Terrain PHAOS / Distributeur / Revendeur Mobile))
    PH((SYSTEME PHAOS))

    UC1([Choisir canal Retour et saisir formulaire + preuves / photos])
    UC2([Capturer GPS auto et horodater dans section Retour])
    UC3([Calculer entrée en stock et passer QR code et produit en En stock])

    AG --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<include>>"| UC3
    UC3 --> PH
```

---

# Module 5 : Rebut produit / stock
Extrait de code
```mermaid
flowchart LR
    AG((Agent Terrain PHAOS / Distributeur Mobile))
    PH((SYSTEME PHAOS))

    UC1([Choisir canal Rebut et saisir formulaire + preuves / photos])
    UC2([Capturer GPS auto et horodater dans section Rebut])
    UC3([Calculer diminution de stock et passer QR code et produit en Rebuté])
    UC4([Bloquer automatiquement le QR code et le produit])

    AG --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> PH
    UC2 -.->|"<<include>>"| UC3
    UC3 --> PH
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
```

---

# Module 6 : Garantie (1 mois) et suivi d'usage SAV
Extrait de code
```mermaid
flowchart LR
    AG((Agent Terrain PHAOS / Distributeur Mobile))
    SA((Superadmin Web))
    PH((SYSTEME PHAOS))

    UC1([Activer garantie 1 mois à la réception bénéficiaire et passer Sous-garantie])
    UC2([Afficher % garantie en mode liste dans section GARANTIE])
    UC3([Saisir Suivi d'usage ménage, sensibilisation, utilisation/incident, note 1-5])
    UC4([Capturer GPS auto et horodater dans section Suivi d'usage])
    UC5([Vérifier garantie et orienter vers Retour ou Rebut])

    PH --> UC1
    UC1 -.->|"<<include>>"| UC2
    UC2 --> SA
    AG --> UC3
    UC3 -.->|"<<include>>"| UC4
    UC4 --> PH
    UC4 --> UC5
    UC5 --> SA
```
