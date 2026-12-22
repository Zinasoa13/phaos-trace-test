```mermaid
classDiagram
    class Utilisateur {
        +UUID id
        +String nom_utilisateur
        +String email
        +String mot_de_passe_hash
        +String role
        +String sous_role
        +Boolean est_independant
        +String dolibarr_tiers_id
        +Boolean est_actif
        +DateTime date_creation
        +creerCompte()
        +connexion()
        +deconnexion()
    }

    class Abonnement {
        +UUID id
        +String statut
        +DateTime date_debut
        +DateTime date_expiration
        +Float pourcentage_restant
        +activerAbonnement()
        +calculerPourcentageRestant()
        +verifierEtatActif()
        +reactiverAbonnement()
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
        +Boolean est_bloque
        +synchroniserDolibarrSansQR()
        +recupererDepuisDolibarr()
        +mettreAJourStatut()
        +bloquerProduit()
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

    class Commande {
        +UUID id
        +String reference_dolibarr
        +String statut_commande
        +DateTime date_commande
        +enregistrerCommande()
        +genererBonCommande()
        +mettreAJourStatutCommande()
    }

    class Expedition {
        +UUID id
        +String etape
        +String statut
        +Integer quantite_livree
        +Integer quantite_brouillon_deduction
        +Float latitude_debut
        +Float longitude_debut
        +DateTime date_debut
        +Float latitude_livraison
        +Float longitude_livraison
        +DateTime date_livraison
        +demarrerExpedition()
        +enregistrerLivraison()
        +preparerDeductionBrouillon()
        +validerLivraison()
    }

    class Vente {
        +UUID id
        +String client
        +Float prix_vente
        +Float montant_total
        +String moyen_paiement
        +String statut_paiement
        +String terminal
        +Float latitude
        +Float longitude
        +DateTime date_vente
        +enregistrerVente()
        +calculerTotal()
        +marquerPaye()
        +synchroniserFicheProduitDolibarr()
    }

    class Distribution {
        +UUID id
        +String canal
        +String id_menage
        +String nom_menage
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

    class Retour {
        +UUID id
        +String origine_mouvement
        +String motif
        +Float latitude
        +Float longitude
        +DateTime date_retour
        +enregistrerRetour()
        +calculerEntreeStock()
    }

    class Rebut {
        +UUID id
        +String origine_mouvement
        +String motif
        +Float latitude
        +Float longitude
        +DateTime date_rebut
        +enregistrerRebut()
        +calculerSortieStock()
        +bloquerQRCodeEtProduit()
    }

    class Garantie {
        +UUID id
        +String statut
        +DateTime date_activation
        +DateTime date_expiration
        +Float pourcentage_restant
        +activerGarantie()
        +calculerPourcentageGarantie()
    }

    class SuiviUsageSAV {
        +UUID id
        +String id_menage
        +String nom_menage
        +Boolean sensibilisation_realisee
        +String categorie_suivi
        +String detail_utilisation
        +String detail_incident
        +Integer satisfaction_etoiles
        +Float latitude
        +Float longitude
        +DateTime date_suivi
        +enregistrerSuiviUsage()
        +orienterVersRetourOuRebut()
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
        +String statut_commercial
        +envoyerFicheProduit()
        +recupererFicheProduit()
        +mettreAJourInfosVente()
    }

    Utilisateur "0..1" --> "0..1" Abonnement : possede
    Utilisateur "0..1" --> "0..1" TiersDolibarr : lie_a
    Utilisateur "1" --> "*" LotImport : importe
    Utilisateur "1" --> "*" ControleInventaire : effectue
    Utilisateur "1" --> "*" Commande : saisit
    Utilisateur "1" --> "*" Expedition : execute
    Utilisateur "1" --> "*" Vente : realise
    Utilisateur "1" --> "*" Distribution : enregistre
    Utilisateur "1" --> "*" Transfert : execute
    Utilisateur "1" --> "*" Retour : enregistre
    Utilisateur "1" --> "*" Rebut : enregistre
    Utilisateur "1" --> "*" SuiviUsageSAV : effectue
    Utilisateur "1" --> "*" AlerteAnomalie : traite

    LotImport "1" --> "*" Produit : contient
    LotProduit "1" --> "*" Produit : regroupe
    Produit "1" --> "1" CodeQR : possede
    Produit "0..1" --> "0..1" FicheProduitDolibarr : synchronise_avec
    Produit "0..1" --> "0..1" Garantie : couvert_par

    Entrepot "1" --> "*" ControleInventaire : accueille
    Entrepot "1" --> "*" Transfert : source_ou_destination

    Commande "1" --> "*" Produit : concerne
    Commande "1" --> "*" Expedition : genere

    ControleInventaire "1" --> "*" Produit : controle
    Expedition "1" --> "*" Produit : achemine
    Vente "1" --> "*" Produit : vend
    Distribution "1" --> "1" Produit : distribue
    Transfert "1" --> "*" Produit : deplace
    Retour "1" --> "1" Produit : retourne
    Rebut "1" --> "1" Produit : rebute
    SuiviUsageSAV "1" --> "1" Produit : evalue

    Garantie "1" --> "*" SuiviUsageSAV : suit

    ControleInventaire "1" --> "*" PiecePreuve : joint
    Expedition "1" --> "*" PiecePreuve : joint
    Vente "1" --> "*" PiecePreuve : joint
    Distribution "1" --> "*" PiecePreuve : joint
    Transfert "1" --> "*" PiecePreuve : joint
    Retour "1" --> "*" PiecePreuve : joint
    Rebut "1" --> "*" PiecePreuve : joint

    CodeQR "0..1" --> "*" AlerteAnomalie : signale
    ControleInventaire "0..1" --> "*" AlerteAnomalie : signale
    Expedition "0..1" --> "*" AlerteAnomalie : signale
    Transfert "0..1" --> "*" AlerteAnomalie : signale
```