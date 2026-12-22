```mermaid
classDiagram
    class Utilisateur {
        +UUID id
        +String nom_utilisateur
        +String email
        +String mot_de_passe_hash
        +String role
        +String sous_role
        +String dolibarr_tiers_id
        +Boolean est_actif
        +DateTime date_creation
        +creerCompte()
        +connexion()
        +deconnexion()
    }

    class LotImport {
        +UUID id
        +String nom_fichier
        +String empreinte_fichier
        +Integer nombre_lignes
        +String statut
        +DateTime date_creation
        +importerExcel()
        +mapperColonnes()
        +sauvegarderTableauLocal()
    }

    class LotProduit {
        +UUID id
        +String code_lot
        +String id_entreprise_ref
        +String signature_caracteristiques
        +DateTime date_creation
        +genererCodeLot()
    }

    class Produit {
        +UUID id
        +String id_produit_source
        +String id_entreprise_ref
        +String numero_serie
        +String reference_lot
        +String categorie
        +String modele
        +String combustible
        +String materiau
        +Float prix_indicatif
        +Float masse
        +Float rendement
        +Float economie_combustible
        +String chambre_combustion
        +Float epaisseur_insert
        +Float epaisseur_coque
        +Float hauteur_pose_marmite
        +String dimensions
        +String duree_de_vie
        +String statut_conformite
        +String unite
        +String statut_stock
        +Integer unites_en_transit
        +synchroniserDolibarrSansQR()
        +recupererDepuisDolibarr()
        +mettreAJourStatut()
    }

    class CodeQR {
        +UUID id
        +String code
        +String url_image
        +String statut
        +DateTime date_generation
        +DateTime date_activation
        +genererDepuisSerie()
        +verifierDoublon()
        +activer()
        +bloquer()
        +regenerer()
        +exporterPlanchePDF()
    }

    class Entrepot {
        +UUID id
        +String nom
        +String libelle_lieu
        +Float latitude
        +Float longitude
        +String nom_contact
        +String telephone_contact
    }

    class ControleInventaire {
        +UUID id
        +String type_controle
        +String lieu_entrepot
        +String nom_responsable
        +String contact_responsable
        +Float latitude
        +Float longitude
        +String score_risque
        +String statut
        +DateTime date_creation
        +soumettreInventaire()
        +executerControleAuto()
        +calculerScoreRisque()
    }

    class Distribution {
        +UUID id
        +String canal
        +String beneficiaire
        +String nom_projet
        +String type_projet
        +String responsable_financement
        +String responsable_distributeur
        +String region
        +String commune
        +String district
        +Float prix
        +String statut_paiement
        +Float latitude
        +Float longitude
        +DateTime date_distribution
        +enregistrerDistribution()
        +decrementerStock()
    }

    class Transfert {
        +UUID id
        +String statut
        +Integer quantite_expediee
        +Integer quantite_recue
        +Integer quantite_brouillon_deduction
        +Float latitude_expedition
        +Float longitude_expedition
        +DateTime date_expedition
        +Float latitude_reception
        +Float longitude_reception
        +DateTime date_reception
        +demarrerTransfert()
        +recevoirTransfert()
        +preparerDeductionBrouillon()
        +validerTransfert()
        +appliquerAjustementStock()
    }

    class PiecePreuve {
        +UUID id
        +String type_source
        +String url_fichier
        +String type_mime
        +DateTime date_capture
        +joindrePreuve()
    }

    class AlerteAnomalie {
        +UUID id
        +String type_anomalie
        +String gravite
        +String couleur
        +String statut
        +String description
        +DateTime date_detection
        +DateTime date_resolution
        +declencherAlerte()
        +marquerCommeTraite()
    }

    class TiersDolibarr {
        +String id_tiers
        +String nom
        +String type_client
        +synchroniserTiers()
    }

    class FicheProduitDolibarr {
        +String id_produit_dolibarr
        +String ref
        +String libelle
        +Float prix
        +envoyerFicheProduit()
        +recupererFicheProduit()
    }

    Utilisateur "1" --> "*" LotImport : importe
    Utilisateur "1" --> "*" ControleInventaire : effectue
    Utilisateur "1" --> "*" Distribution : enregistre
    Utilisateur "1" --> "*" Transfert : execute
    Utilisateur "1" --> "*" AlerteAnomalie : traite
    Utilisateur "0..1" --> "0..1" TiersDolibarr : lie_a

    LotImport "1" --> "*" Produit : contient
    LotProduit "1" --> "*" Produit : regroupe
    Produit "1" --> "1" CodeQR : possede
    Produit "0..1" --> "0..1" FicheProduitDolibarr : synchronise_avec

    Entrepot "1" --> "*" ControleInventaire : accueille
    Entrepot "1" --> "*" Transfert : source_ou_destination

    ControleInventaire "1" --> "*" Produit : controle
    Distribution "1" --> "1" Produit : distribue
    Transfert "1" --> "*" Produit : deplace

    ControleInventaire "1" --> "*" PiecePreuve : joint
    Distribution "1" --> "*" PiecePreuve : joint
    Transfert "1" --> "*" PiecePreuve : joint

    CodeQR "0..1" --> "*" AlerteAnomalie : signale
    ControleInventaire "0..1" --> "*" AlerteAnomalie : signale
    Transfert "0..1" --> "*" AlerteAnomalie : signale
```