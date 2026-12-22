# DIAGRAMME DE CLASSES — PHAOS TRACE

Ce diagramme synthétise les fonctionnalités de [usecase.md](./usecase.md) et les échanges de [séquence.md](./séquence.md) avec les entités TypeORM présentes dans l'API.

**Notation :** `+` public, `-` privé, `#` protégé; le suffixe `$` indique une méthode statique. Les cardinalités sont exprimées à chaque extrémité des associations. Les propriétés montrées sont les principales propriétés métier, les champs techniques d'audit et de dates étant omis lorsqu'ils sont répétitifs. Les classes stéréotypées `<<conceptuel>>` synthétisent les objets métiers décrits dans les cas d'utilisation et séquences, mais ne correspondent pas à des entités TypeORM identifiées dans les sources. Les deux mappings ORM portant le nom `Entrepot` et ciblant la table `entrepots` sont regroupés sous une seule classe métier.

```mermaid
classDiagram
direction LR

class Utilisateur {
  +UUID id
  +string username
  +string email
  +string passwordHash
  +string firstName
  +string lastName
  +string phoneNumber
  +boolean isActive
  +boolean isSuspended
  +AgentType agentType
  +UUID roleId
  +UUID organizationId
  +string dolibarrTiersId
  +Date lastLoginAt
  +nom() string
  +est_actif() boolean
}

class Role {
  +UUID id
  +RoleName name
  +string label
  +string description
  +boolean isSystem
}

class Permission {
  +UUID id
  +string name
  +string resource
  +string action
  +string description
}

class RolePermission {
  +UUID id
  +UUID roleId
  +UUID permissionId
  +Date createdAt
}

class UserSession {
  +UUID id
  +UUID userId
  +string refreshTokenHash
  +string ipAddress
  +string userAgent
  +boolean isRevoked
  +Date expiresAt
}

class Organisation {
  +UUID id
  +string name
  +string code
  +OrganizationType type
  +string email
  +string phone
  +string address
  +string dolibarrTiersId
  +boolean isActive
  +StatutValidationCompte statut_validation
}

class CompanyProfile {
  +UUID id
  +UUID organizationId
  +string taxId
  +string registrationNumber
  +string industrySector
  +string website
}

class DonorProfile {
  +UUID id
  +UUID organizationId
  +string fundingFocus
  +string countryOfOrigin
  +decimal totalCommittedFunding
}

class MinistryProfile {
  +UUID id
  +UUID organizationId
  +string jurisdiction
  +string department
  +string accreditationCode
}

class Abonnement {
  +UUID id
  +UUID utilisateur_id
  +StatutAbonnement statut
  +Date date_debut
  +Date date_expiration
  +float pourcentage_restant
  +initialiserCycleAvantInsertion() void
  +calculerPourcentageRestant(referenceDate) number
  +actualiserEtatEtPourcentage(referenceDate) void
  +activerCycle30Jours(dateDebut) void
  +suspendre() void
  +marquerExpire() void
  +estActifEtValide(referenceDate) boolean
}

class Subscription {
  +UUID id
  +UUID organizationId
  +UUID planId
  +SubscriptionStatus status
  +Date startDate
  +Date endDate
  +boolean autoRenew
}

class SubscriptionPlan {
  +UUID id
  +string code
  +string name
  +decimal price
  +string currency
  +int durationMonths
  +boolean isActive
}

class SubscriptionFeature {
  +UUID id
  +string code
  +string name
  +string description
}

class PlanFeature {
  +UUID id
  +UUID planId
  +UUID featureId
  +boolean isEnabled
  +int limitValue
}

class LotImport {
  +UUID id
  +string nom_fichier
  +string empreinte_fichier
  +int nombre_lignes
  +StatutLotImport statut
  +nomFichier() string
  +empreinteFichier() string
}

class LotProduit {
  +UUID id
  +string code_lot
  +UUID id_entreprise_ref
  +string signature_caracteristiques
}

class Produit {
  +UUID id
  +string numero_serie
  +string id_produit
  +string entreprise
  +string reference_lot
  +string categorie
  +string modele
  +string combustible
  +string materiau
  +number prix_indicatif
  +number masse
  +number rendement
  +number economie_combustible
  +string dimensions
  +int unites
  +StatutConformite statut_conformite
  +float score_risque
  +StatutStock statut_stock
  +int unites_en_transit
  +UUID entrepot_id
  +UUID lot_import_id
  +UUID lot_produit_id
  +UUID code_qr_id
  +string id_produit_dolibarr
  +rattacherAEntrepotEnStock(entrepotId) void
  +verrouillerEnLitigeTransfert(motif) void
  +leverLitigeTransfert(prochainStatutStock) void
  +verifierEligibiliteDistributionOuTransfert() boolean
  +peutEtreDistribueOuTransfere() boolean
  +estBloque() boolean
}

class CodeQR {
  +UUID id
  +string code
  +string url_image
  +StatutCodeQr statut
  +Date date_generation
  +Date date_activation
  +UUID produit_id
  +estActivable() boolean
  +estActive() boolean
  +estReserve() boolean
  +estBloque() boolean
}

class Entrepot {
  +UUID id
  +string code
  +string nom
  +string libelle_lieu
  +string description
  +boolean is_default
  +string dolibarr_warehouse_id
  +string region
  +string district
  +string commune
  +float latitude
  +float longitude
  +int stock_disponible
  +int unites_en_transit
  +boolean est_actif
  +ajusterStockEtTransit(params) void
}

class ControleInventaire {
  +UUID id
  +string type_controle
  +string lieu_entrepot
  +string nom_responsable
  +string contact_responsable
  +float latitude
  +float longitude
  +ScoreRisqueControle score_risque
  +StatutControleInventaire statut
  +string decision_resolution
  +string commentaire_resolution
  +Date date_resolution
  +UUID entrepot_id
}

class PiecePreuve {
  +UUID id
  +TypeSourcePiecePreuve type_source
  +string url_fichier
  +string type_mime
  +UUID controle_inventaire_id
  +UUID distribution_id
  +string source_type
  +UUID source_id
  +Date date_capture
}

class Commande {
  +UUID id
  +string reference_dolibarr
  +string bon_commande_ref
  +StatutCommande statut_commande
  +string client_tiers_id
  +UUID entrepot_destinataire_id
  +Date date_commande
  +codeStatut() int
}

class CommandeProduit {
  +UUID id
  +UUID commande_id
  +UUID produit_id
  +UUID code_qr_id
  +int quantite_reservee
  +Date date_reservation
}

class Expedition {
  +UUID id
  +UUID commande_id
  +EtapeExpedition etape
  +StatutExpedition statut
  +int quantite_livree
  +int quantite_brouillon_deduction
  +string bon_livraison_ref
  +string bon_livraison_url
  +json photos_chargement
  +json photos_livraison
  +float latitude_depart
  +float longitude_depart
  +Date date_depart
  +float latitude_arrivee
  +float longitude_arrivee
  +Date date_livraison
  +string motif_blocage
}

class Transfert {
  +UUID id
  +UUID entrepot_source_id
  +UUID entrepot_destination_id
  +StatutTransfert statut
  +int quantite_expediee
  +int quantite_recue
  +int ecart_quantite
  +int quantite_brouillon_deduction
  +float latitude_expedition
  +float longitude_expedition
  +Date date_expedition
  +float latitude_reception
  +float longitude_reception
  +Date date_reception
  +string motif_anomalie
  +calculerEcart() number
  +aEcartQuantite() boolean
  +transitionnerVers(prochainStatut) void
  +enregistrerReceptionBrouillon(params) void
  +validerTransfert(params) void
  +declarerAnomalieEcart(params) void
  +regulariserTransfert(params) void
  +bloquerTransfert(params) void
}

class Distribution {
  +UUID id
  +CanalDistribution canal
  +UUID produit_id
  +UUID menage_id
  +string nom_beneficiaire
  +string prenom_beneficiaire
  +string piece_identite
  +string nom_projet
  +string type_projet
  +string responsable_financement
  +string responsable_distributeur
  +string region
  +string commune
  +string district
  +string localite
  +number prix
  +StatutPaiementDistribution statut_paiement
  +float latitude
  +float longitude
  +Date date_distribution
  +StatutSynchronisationDolibarr dolibarr_sync_status
}

class Beneficiaire {
  +UUID id
  +string nom_chef_menage
  +string sexe
  +int nombre_personnes
  +string telephone
  +string district
  +string commune
  +string region
  +string village
  +string numero_serie
  +UUID produit_id
  +UUID distribution_id
  +UUID projet_id
  +StatutAchatMenage statut_achat
}

class Projet {
  +UUID id
  +string titre
  +string description
  +string[] regions
  +UUID ministere_id
  +string nom_ministere
  +UUID bailleur_id
  +string nom_bailleur
  +UUID distribution_id
  +Date date_distribution_prevue
}

class Alerte {
  +UUID id
  +string type_anomalie
  +GraviteAlerte gravite
  +CouleurAlerte couleur
  +StatutAlerte statut
  +string description
  +UUID transfert_id
  +int ecart_quantite
  +UUID controle_inventaire_id
  +UUID code_qr_id
  +string numero_serie
  +UUID produit_id
  +Date date_detection
  +Date date_resolution
  +emettreNotificationPrioritaireSuperadmin(dateNotification) void
  +marquerCommeTraite(params) void
  +maintenirAlerteActiveEnLitige(params) void
  +mettreAJourStatut(prochainStatut, dateResolution) void
  +creerAlerteEcartTransfert(params) Alerte$
}

class AlerteAnomalie {
  +UUID id
  +string type_anomalie
  +GraviteAlerte gravite
  +CouleurAlerte couleur
  +StatutAlerte statut
  +string description
  +Date date_detection
  +Date date_resolution
  +UUID code_qr_id
  +string numero_serie
  +UUID produit_id
  +json metadata
}

class AuditLog {
  +UUID id
  +UUID userId
  +string action
  +string entity
  +string entityId
  +UUID organizationId
  +string ipAddress
  +json details
  +Date createdAt
}

class RoleName {
  <<enumeration>>
  SUPER_ADMIN
  COMPANY_MANAGER
  STOCK_MANAGER
  FIELD_AGENT
  MINISTRY
  DONOR
}

class AgentType {
  <<enumeration>>
  INTERNAL
  RESELLER
  DISTRIBUTOR
}

class OrganizationType {
  <<enumeration>>
  PHAOS
  COMPANY
  MINISTRY
  DONOR
  RESELLER
  DISTRIBUTOR
}

class StatutValidationCompte {
  <<enumeration>>
  EN_ATTENTE
  VALIDE
  REJETE
}

class StatutAbonnement {
  <<enumeration>>
  ACTIF
  EXPIRE
  SUSPENDU
}

class SubscriptionStatus {
  <<enumeration>>
  ACTIVE
  EXPIRED
  SUSPENDED
  CANCELLED
}

class StatutLotImport {
  <<enumeration>>
  EN_COURS
  VALIDE
  REJETE
}

class TypeSourcePiecePreuve {
  <<enumeration>>
  INVENTAIRE
  TRANSFERT
  DISTRIBUTION
}

class StatutAchatMenage {
  <<enumeration>>
  VALIDEE
  NON_VALIDEE
}

class GraviteAlerte {
  <<enumeration>>
  FAIBLE
  MOYENNE
  GRAVE
}

class CouleurAlerte {
  <<enumeration>>
  VERT
  ORANGE
  ROUGE
}

class StatutAlerte {
  <<enumeration>>
  OUVERTE
  EN_COURS
  RESOLUE
}

class StatutSynchronisationDolibarr {
  <<enumeration>>
  EN_ATTENTE
  SYNCHRONISEE
  NON_APPLICABLE
}

class StatutStock {
  <<enumeration>>
  EN_ATTENTE
  EN_STOCK
  RESERVE
  EN_TRANSIT
  BLOQUE
  DISTRIBUE
  REFORME
}

class StatutConformite {
  <<enumeration>>
  EN_ATTENTE
  CONFORME
  VALIDE
  NON_CONFORME
  NON_CONFORME_MINEUR
  NON_CONFORME_MAJEUR
}

class StatutCodeQr {
  <<enumeration>>
  NON_ATTRIBUE
  ACTIVE
  RESERVE
  BLOQUE
  DISTRIBUE
}

class StatutTransfert {
  <<enumeration>>
  INITIE
  EN_TRANSIT
  RECEPTION_BROUILLON
  VALIDE
  BLOQUE
  ANOMALIE
}

class StatutCommande {
  <<enumeration>>
  VALIDEE
  EN_COURS_EXPEDITION
  DELIVREE
}

class EtapeExpedition {
  <<enumeration>>
  DEBUT_EXPEDITION
  LIVRAISON
}

class StatutExpedition {
  <<enumeration>>
  EN_COURS
  LIVRE
  BLOQUE
}

class CanalDistribution {
  <<enumeration>>
  GRATUIT
  SUBVENTIONNE
}

class StatutPaiementDistribution {
  <<enumeration>>
  NON_APPLICABLE
  EN_ATTENTE
  PAYE
}

class ScoreRisqueControle {
  <<enumeration>>
  VERT
  ORANGE
  ROUGE
}

class StatutControleInventaire {
  <<enumeration>>
  SOUMIS
  CONFORME
  ANOMALIE
  RESOLU
}

class Vente {
  <<conceptuel>>
  +UUID id
  +string client
  +string terminal
  +Date date_vente
  +number montant_total
  +string moyen_paiement
  +StatutPaiementVente statut_paiement
  +float latitude
  +float longitude
  +Date date_capture
  +calculerTotal() number
  +marquerPaiementPaye() void
  +valider() void
}

class VenteProduit {
  <<conceptuel>>
  +UUID id
  +UUID vente_id
  +UUID produit_id
  +string numero_serie
  +number prix_vente
}

class Retour {
  <<conceptuel>>
  +UUID id
  +UUID produit_id
  +string mouvement_origine
  +string motif
  +string[] preuves
  +float latitude
  +float longitude
  +Date date_retour
  +valider() void
}

class Rebut {
  <<conceptuel>>
  +UUID id
  +UUID produit_id
  +string mouvement_origine
  +string motif
  +string[] preuves
  +float latitude
  +float longitude
  +Date date_rebut
  +valider() void
}

class Garantie {
  <<conceptuel>>
  +UUID id
  +UUID produit_id
  +UUID beneficiaire_id
  +Date date_activation
  +Date date_expiration
  +float pourcentage_restant
  +string statut
  +activer(dateReception) void
  +calculerPourcentageRestant(dateReference) number
  +estActive(dateReference) boolean
}

class SuiviUsage {
  <<conceptuel>>
  +UUID id
  +UUID garantie_id
  +UUID beneficiaire_id
  +string type_suivi
  +string detail_usage_ou_incident
  +boolean sensibilisation_realisee
  +int satisfaction
  +float latitude
  +float longitude
  +Date date_suivi
  +valider() void
}

class StatutPaiementVente {
  <<enumeration>>
  PAYE
}

Utilisateur "*" --> "1" Role : possède
Utilisateur "0..*" --> "0..1" Organisation : appartient à
Utilisateur "1" *-- "0..*" UserSession : ouvre
Utilisateur "1" -- "0..1" Abonnement : client abonné
Organisation "1" *-- "0..1" CompanyProfile : profil entreprise
Organisation "1" *-- "0..1" DonorProfile : profil bailleur
Organisation "1" *-- "0..1" MinistryProfile : profil ministère
Organisation "1" -- "0..*" Subscription : souscrit
SubscriptionPlan "1" -- "0..*" Subscription : définit
SubscriptionPlan "1" *-- "0..*" PlanFeature : comprend
SubscriptionFeature "1" -- "0..*" PlanFeature : configure
Role "1" *-- "0..*" RolePermission : accorde
Permission "1" *-- "0..*" RolePermission : référencée par
LotImport "0..1" <-- "0..*" Produit : import source
LotProduit "0..1" <-- "0..*" Produit : lot métier
Entrepot "1" <-- "0..*" Produit : stocké dans
Entrepot "0..*" -- "0..*" Organisation : organisations autorisées
Produit "0..1" -- "0..1" CodeQR : QR associé
Entrepot "1" -- "0..*" ControleInventaire : contrôles
ControleInventaire "0..*" -- "0..*" Produit : vérifie
ControleInventaire "0..1" o-- "0..*" PiecePreuve : preuves
Distribution "0..1" o-- "0..*" PiecePreuve : preuves
Commande "1" *-- "0..*" CommandeProduit : lignes réservées
Produit "1" -- "0..*" CommandeProduit : réservé via
CodeQR "0..1" -- "0..*" CommandeProduit : QR réservé
Commande "1" *-- "0..*" Expedition : expéditions
Entrepot "1" <-- "0..*" Transfert : entrepôt source
Entrepot "1" <-- "0..*" Transfert : entrepôt destination
Transfert "0..*" -- "0..*" Produit : produits expédiés
Transfert "0..*" -- "0..*" Produit : produits reçus
Produit "1" -- "0..1" Distribution : produit distribué
Beneficiaire "0..1" <-- "0..*" Distribution : bénéficiaire
Beneficiaire "0..1" --> "0..*" Produit : produit référencé
Organisation "0..1" <-- "0..*" Projet : ministère
Organisation "0..1" <-- "0..*" Projet : bailleur
Distribution "0..1" <-- "0..*" Projet : rattachement
Distribution "0..1" <-- "0..*" Beneficiaire : distribution liée
Projet "0..1" <-- "0..*" Beneficiaire : projet lié
Utilisateur "0..1" <-- "0..*" AuditLog : auteur

Utilisateur ..> RoleName : role métier
Utilisateur ..> AgentType : type agent
Organisation ..> OrganizationType : type
Organisation ..> StatutValidationCompte : validation
Abonnement ..> StatutAbonnement : état
Subscription ..> SubscriptionStatus : état
LotImport ..> StatutLotImport : état
Produit ..> StatutStock : état stock
Produit ..> StatutConformite : conformité
CodeQR ..> StatutCodeQr : état QR
Transfert ..> StatutTransfert : état
Commande ..> StatutCommande : état
Expedition ..> EtapeExpedition : étape
Expedition ..> StatutExpedition : état
Distribution ..> CanalDistribution : canal
Distribution ..> StatutPaiementDistribution : paiement
Distribution ..> StatutSynchronisationDolibarr : synchronisation
Beneficiaire ..> StatutAchatMenage : achat
ControleInventaire ..> ScoreRisqueControle : score
ControleInventaire ..> StatutControleInventaire : statut
PiecePreuve ..> TypeSourcePiecePreuve : source
Alerte ..> GraviteAlerte : gravité
Alerte ..> CouleurAlerte : couleur
Alerte ..> StatutAlerte : statut
AlerteAnomalie ..> GraviteAlerte : gravité
AlerteAnomalie ..> CouleurAlerte : couleur
AlerteAnomalie ..> StatutAlerte : statut

Vente "1" *-- "1..*" VenteProduit : lignes vendues
Produit "1" -- "0..*" VenteProduit : vendu comme
Produit "1" -- "0..*" Retour : retourné
Produit "1" -- "0..*" Rebut : mis au rebut
Produit "1" -- "0..1" Garantie : couvert par
Beneficiaire "1" -- "0..*" Garantie : bénéficiaire
Garantie "1" *-- "0..*" SuiviUsage : suivis
Beneficiaire "1" <-- "0..*" SuiviUsage : ménage suivi
Vente ..> StatutPaiementVente : paiement automatique

note for Alerte "Références transfert_id, controle_inventaire_id, code_qr_id et produit_id stockées comme UUID; aucune relation ORM directe."
note for AlerteAnomalie "Références produit_id et code_qr_id stockées comme UUID; aucune relation ORM directe."
note for PiecePreuve "source_type/source_id constituent un lien polymorphique; la relation dépend du type de source."
```