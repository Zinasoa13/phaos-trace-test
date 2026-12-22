# DIAGRAMME DE CLASSES — PHAOS TRACE (v2)

Ce document présente le diagramme de classes de **PHAOS TRACE**, établi uniquement à partir des **entités TypeORM réellement présentes dans l'API** (`apps/api/src/modules/**/entities`). Le modèle étant volumineux, il est **découpé en 11 modules cohérents**, précédés d'une vue d'ensemble ; les modules les plus volumineux (1, 2, 4, 6, 7, 8, 9 et 10) sont eux-mêmes présentés en **deux diagrammes** (x.1 et x.2).

**Notation :** tous les attributs et fonctions sont précédés de `+` (public) : dans `apps/api/src/modules`, les propriétés et méthodes des entités TypeORM et des services n'ont aucun modificateur `private` / `protected` (visibilité publique par défaut de TypeScript), et les méthodes privées des services (helpers internes) ne sont pas représentées ; les cardinalités sont indiquées à chaque extrémité des associations ; les classes stéréotypées `<<externe>>` (sans attributs) appartiennent à un autre module et ne sont affichées que pour matérialiser les liens inter-modules ; les `enum` listent les valeurs des énumérations ; sous le séparateur `--`, chaque classe liste ses **fonctions** : méthodes de l'entité et opérations métier exposées par le service correspondant (`QrService`, `VentesService`, `DistributionsService`, etc.). Les types de retour absents correspondent à des types composites non simplifiables. Les champs techniques répétitifs (dates de création / mise à jour, `deletedAt`) sont omis. Tous les noms (classes, attributs, fonctions, paramètres et types) sont en **français** ; ceux qui diffèrent des identifiants anglais du code sont listés dans l'[annexe de correspondance](#annexe--correspondance-avec-les-identifiants-du-code), en fin de document (par exemple `User` → `Utilisateur`, `Organization` → `Organisation`).

## Sommaire

0. [Vue d'ensemble des modules](#0-vue-densemble-des-modules)
1. [Identité et accès](#1-identité-et-accès)
   - [1.1 Utilisateurs et sessions](#11-utilisateurs-et-sessions)
   - [1.2 Rôles et permissions](#12-rôles-et-permissions)
2. [Organisations](#2-organisations)
   - [2.1 Organisation et rattachements](#21-organisation-et-rattachements)
   - [2.2 Profils spécialisés](#22-profils-spécialisés)
3. [Abonnements](#3-abonnements)
4. [Produits, lots et codes QR](#4-produits-lots-et-codes-qr)
   - [4.1 Imports et lots](#41-imports-et-lots)
   - [4.2 Produit et code QR](#42-produit-et-code-qr)
5. [Entrepôts et pièces justificatives](#5-entrepôts-et-pièces-justificatives)
6. [Distribution, bénéficiaires et projets](#6-distribution-bénéficiaires-et-projets)
   - [6.1 Distribution et bénéficiaires](#61-distribution-et-bénéficiaires)
   - [6.2 Projets et quotas régionaux](#62-projets-et-quotas-régionaux)
7. [Ventes](#7-ventes)
   - [7.1 Vente](#71-vente)
   - [7.2 Lignes de vente](#72-lignes-de-vente)
8. [SAV : retours, rebuts et remplacements](#8-sav--retours-rebuts-et-remplacements)
   - [8.1 Retour et rebut](#81-retour-et-rebut)
   - [8.2 Remplacement](#82-remplacement)
9. [Garanties et suivi d'usage](#9-garanties-et-suivi-dusage)
   - [9.1 Garanties](#91-garanties)
   - [9.2 Suivi d'usage](#92-suivi-dusage)
10. [Alertes et anomalies](#10-alertes-et-anomalies)
   - [10.1 Anomalies](#101-anomalies)
   - [10.2 Alertes](#102-alertes)
11. [Audit et notifications](#11-audit-et-notifications)
12. [Annexe : correspondance avec les identifiants du code](#annexe--correspondance-avec-les-identifiants-du-code)

---

## 0. Vue d'ensemble des modules

Le module **Produits, lots et codes QR** est le cœur métier : les **Entrepôts**, les opérations terrain (**Distribution**, **Ventes**, **SAV**) et le suivi aval (**Garanties et suivi d'usage**) s'y rattachent. Les modules transverses (**Identité et accès**, **Organisations**, **Abonnements**, **Audit et notifications**) encadrent la sécurité et les acteurs. Le module **Alertes et anomalies** référence les autres modules par simples identifiants UUID, sans relation ORM directe.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Vue d'ensemble des modules
skinparam linetype ortho
skinparam nodesep 45
skinparam ranksep 75
skinparam defaultFontSize 13

package "Transverse" {
  [1. Identité et accès] as IDENT
  [2. Organisations] as ORGA
  [3. Abonnements] as ABO
  [11. Audit et notifications] as AUDIT
}

package "Cœur métier" {
  [5. Entrepôts et preuves] as ENTR
  [4. Produits, lots et QR] as PROD
}

package "Opérations terrain" {
  [6. Distribution, bénéficiaires\net projets] as DIST
  [7. Ventes] as VENTE
  [8. SAV] as SAV
}

package "Suivi aval" {
  [9. Garanties et suivi d'usage] as GAR
}

[10. Alertes et anomalies] as ALERT

IDENT --> ORGA
ORGA --> ABO
IDENT --> AUDIT
ORGA --> ENTR
ENTR --> PROD
PROD --> DIST
PROD --> VENTE
PROD --> SAV
DIST --> GAR
VENTE --> GAR
ALERT ..> PROD

@enduml
```

---

## 1. Identité et accès

Utilisateurs, rôles, permissions (RBAC), sessions et jetons de réinitialisation de mot de passe.

### 1.1 Utilisateurs et sessions

Utilisateurs, sessions de connexion et jetons de réinitialisation de mot de passe.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 1.1 : Utilisateurs et sessions
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Utilisateur {
    + id: UUID
    + nom_utilisateur: texte
    + email: texte
    + empreinte_mot_de_passe: texte
    + prenom: texte
    + nom: texte
    + numero_telephone: texte
    + telephone: texte
    + code_pin_empreinte: texte
    + adresse: texte
    + sous_role: texte
    + id_tiers_dolibarr: texte
    + est_actif: booléen
    + est_suspendu: booléen
    + doit_changer_mot_de_passe: booléen
    + type_agent: TypeAgent
    + role_id: UUID
    + organisation_id: UUID
    + entrepot_id: UUID
    + derniere_connexion: Date
    --
    + creerParAdmin(dto, auteurId)
    + creerAgentTerrain(dto, …): Utilisateur
    + creerEntrepriseAvecResponsable(dto, …)
    + mettreAJourMotDePasse(utilisateurId, …)
    + connecter(dto, canal, …)
    + connecterParPin(dto, canal)
    + rafraichir(jetonRafraichissement, …)
    + deconnecter(jetonRafraichissement, …)
    + changerMotDePasse(utilisateurId, dto)
}


class SessionUtilisateur {
    + id: UUID
    + utilisateur_id: UUID
    + empreinte_jeton_rafraichissement: texte
    + adresse_ip: texte
    + agent_utilisateur: texte
    + est_revoquee: booléen
    + date_expiration: Date
    --
    + creerSession(…): SessionUtilisateur
    + remplacerSession(…): SessionUtilisateur
    + revoquerSession(sessionId, …)
    + revoquerToutesSessions(utilisateurId)
}


class JetonReinitialisation {
    + id: UUID
    + utilisateur_id: UUID
    + empreinte_jeton: texte
    + date_expiration: Date
    + utilise_le: Date
    + adresse_ip: texte
}


enum TypeAgent {
    INTERNE
    DISTRIBUTEUR
}


class Organisation <<externe>>

class Entrepot <<externe>>

class Abonnement <<externe>>

class JournalAudit <<externe>>


Utilisateur "*" -up-> "0..1" Organisation : appartient à
Utilisateur "*" -up-> "0..1" Entrepot : rattaché à
Utilisateur "1" -up- "0..1" Abonnement : abonnement client
Utilisateur "1" *-left- "0..*" SessionUtilisateur : ouvre
Utilisateur "1" *-right- "0..*" JetonReinitialisation : demande
Utilisateur "1" -down- "0..*" JournalAudit : auteur
Utilisateur .down.> TypeAgent

@enduml
```

### 1.2 Rôles et permissions

Rôles, permissions et contrôle d'accès (RBAC).

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 1.2 : Rôles et permissions
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Role {
    + id: UUID
    + nom: NomRole
    + libelle: texte
    + description: texte
    + est_systeme: booléen
    --
    + obtenirPermissionsRole(roleId): texte[]
}


class Permission {
    + id: UUID
    + nom: texte
    + ressource: texte
    + action: texte
    + description: texte
}


class RolePermission {
    + id: UUID
    + role_id: UUID
    + permission_id: UUID
}


enum NomRole {
    SUPERADMIN
    RESPONSABLE_ENTREPRISE
    RESPONSABLE_PRODUIT
    AGENT_TERRAIN
    MINISTERE
    REVENDEUR
}


class Utilisateur <<externe>>


Utilisateur "*" -down-> "1" Role : possède
Role -[hidden]right- Permission
Role "1" *-down- "0..*" RolePermission : accorde
Permission "1" *-down- "0..*" RolePermission : référencée par
Role .left.> NomRole

@enduml
```

---

## 2. Organisations

Organisations (PHAOS, entreprises, ministères, bailleurs, revendeurs, distributeurs) et leurs profils spécialisés.

### 2.1 Organisation et rattachements

Organisation, son type et ses rattachements (utilisateurs, abonnements, entrepôts, projets).

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 2.1 : Organisation et rattachements
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Organisation {
    + id: UUID
    + nom: texte
    + code: texte
    + type: TypeOrganisation
    + email: texte
    + telephone: texte
    + adresse: texte
    + forme_juridique: texte
    + activite: texte
    + responsable_nom: texte
    + contact_responsable: texte
    + id_tiers_dolibarr: texte
    + est_actif: booléen
    --
    + creer(dto, auteurId): Organisation
    + mettreAJour(id, dto, …): Organisation
    + enregistrerTiersDolibarr(id, tiersId)
}


enum TypeOrganisation {
    PHAOS
    ENTREPRISE
    MINISTERE
    BAILLEUR
    REVENDEUR
    DISTRIBUTEUR
}


class Utilisateur <<externe>>

class Souscription <<externe>>

class Entrepot <<externe>>

class Projet <<externe>>


Organisation "1" -left- "0..*" Utilisateur
Organisation "0..*" -left- "0..*" Entrepot
Organisation "1" -right- "0..*" Souscription
Organisation "0..1" <-right- "0..*" Projet
Organisation .down.> TypeOrganisation

@enduml
```

### 2.2 Profils spécialisés

Profils spécialisés d'une organisation : entreprise, bailleur et ministère.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 2.2 : Profils spécialisés
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class ProfilEntreprise {
    + id: UUID
    + organisation_id: UUID
    + identifiant_fiscal: texte
    + numero_immatriculation: texte
    + secteur_activite: texte
    + site_web: texte
    + metadonnees: json
}


class ProfilBailleur {
    + id: UUID
    + organisation_id: UUID
    + axe_financement: texte
    + pays_origine: texte
    + financement_total_engage: décimal
    + metadonnees: json
}


class ProfilMinistere {
    + id: UUID
    + organisation_id: UUID
    + juridiction: texte
    + departement: texte
    + code_accreditation: texte
    + metadonnees: json
}


class Organisation <<externe>>


Organisation "1" *-down- "0..1" ProfilEntreprise
Organisation "1" *-down- "0..1" ProfilBailleur
Organisation "1" *-down- "0..1" ProfilMinistere

@enduml
```

---

## 3. Abonnements

Abonnement individuel d'un utilisateur (cycle d'un mois avec pourcentage restant) et souscription d'une organisation à un plan avec ses fonctionnalités.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module : Abonnements
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Abonnement {
    + id: UUID
    + utilisateur_id: UUID
    + statut: StatutAbonnement
    + date_debut: Date
    + date_expiration: Date
    + pourcentage_restant: réel
    --
    + initialiserCycleAvantInsertion()
    + calculerPourcentageRestant(…): nombre
    + actualiserEtatEtPourcentage(…)
    + suspendre()
    + marquerExpire()
    + estActifEtValide(dateReference): booléen
    + activerAbonnementInitial(…): Abonnement
    + verifierEtExpirerAbonnements(…): nombre
    + reactiverAbonnement(id, dateReference)
}


class Souscription {
    + id: UUID
    + organisation_id: UUID
    + plan_id: UUID
    + statut: StatutSouscription
    + date_debut: Date
    + date_fin: Date
    + renouvellement_auto: booléen
    + metadonnees: json
    --
    + creerSouscription(dto, …): Souscription
    + renouvelerSouscription(…): Souscription
    + aFonctionnaliteActive(…): booléen
}


class PlanAbonnement {
    + id: UUID
    + code: texte
    + nom: texte
    + description: texte
    + prix: décimal
    + devise: texte
    + duree_mois: entier
    + est_actif: booléen
    --
    + creerPlan(dto): PlanAbonnement
}


class FonctionnaliteAbonnement {
    + id: UUID
    + code: texte
    + nom: texte
    + description: texte
}


class FonctionnalitePlan {
    + id: UUID
    + plan_id: UUID
    + fonctionnalite_id: UUID
    + est_activee: booléen
    + valeur_limite: entier
}


enum StatutAbonnement {
    actif
    expiree
    suspendu
}


enum StatutSouscription {
    ACTIF
    EXPIREE
    SUSPENDU
    ANNULEE
}


class Utilisateur <<externe>>

class Organisation <<externe>>


Utilisateur "1" -down- "0..1" Abonnement : client abonné
Organisation "1" -down- "0..*" Souscription : souscrit
PlanAbonnement "1" -left- "0..*" Souscription : définit
PlanAbonnement "1" *-down- "0..*" FonctionnalitePlan : comprend
FonctionnaliteAbonnement "1" -left- "0..*" FonctionnalitePlan : configure
Abonnement .down.> StatutAbonnement
Souscription .down.> StatutSouscription

@enduml
```

---

## 4. Produits, lots et codes QR

Import de fichiers, lots métier, produits (numéro de série, conformité, stock) et code QR associé.

### 4.1 Imports et lots

Fichiers d'import et lots métier, rattachés aux produits.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 4.1 : Imports et lots
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class LotImport {
    + id: UUID
    + nom_fichier: texte
    + empreinte_fichier: texte
    + nombre_lignes: entier
    + statut: StatutLotImport
    --
    + traiterFichierImport(nomFichier, tampon)
    + previsualiserImportProduits(…)
    + executerChaineImport(lotImportId, …)
    + synchroniserProduitsDolibarr(…)
    + supprimerImport(importId)
}


class LotProduit {
    + id: UUID
    + code_lot: texte
    + id_entreprise_ref: texte
    + signature_caracteristiques: texte
}


enum StatutLotImport {
    EN_COURS
    VALIDE
    REJETE
}


class Produit <<externe>>


Produit "0..*" -down-> "0..1" LotImport : import source
Produit "0..*" -down-> "0..1" LotProduit : lot métier
LotImport .down.> StatutLotImport

@enduml
```

### 4.2 Produit et code QR

Produit (numéro de série, conformité, stock) et code QR associé.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 4.2 : Produit et code QR
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Produit {
    + id: UUID
    + numero_serie: texte
    + id_produit: texte
    + entreprise: texte
    + reference_lot: texte
    + categorie: texte
    + modele: texte
    + combustible: texte
    + materiau: texte
    + prix_indicatif: décimal
    + masse: réel
    + rendement: réel
    + economie_combustible: réel
    + dimensions: texte
    + conformite: texte
    + aspects_techniques: json
    + chambre_combustion: texte
    + epaisseur_insert: réel
    + epaisseur_coque: réel
    + hauteur_pose_marmite: réel
    + duree_vie: texte
    + norme_reference: texte
    + unites: entier
    + statut_conformite: StatutConformite
    + statut_stock: StatutStock
    + statut_vente: StatutVenteProduit
    + score_risque: réel
    + motifs_non_conformite: texte[]
    + entrepot_id: UUID
    + lot_import_id: UUID
    + lot_produit_id: UUID
    + code_qr_id: UUID
    + id_produit_dolibarr: texte
    --
    + rattacherAEntrepotEnStock(entrepotId)
    + estBloque(): booléen
    + verifierEligibiliteDistribution(): booléen
    + peutEtreDistribue(): booléen
    + rechercher(requete, …): Produit[]
    + obtenirDetails(id, utilisateur)
    + obtenirTrajet(produitId, filtres, …)
    + validerEtSynchroniserProduits(items)
    + marquerProduitEtQrRebuteDefinitif(…)
}


class CodeQR {
    + id: UUID
    + code: texte
    + url_image: texte
    + statut: StatutCodeQr
    + date_generation: Date
    + date_activation: Date
    + produit_id: UUID
    --
    + estActivable(): booléen
    + estActive(): booléen
    + estBloque(): booléen
    + previsualiserLot(numeroSeries, …)
    + genererLot(…): ResultatGenerationLot
    + genererIndividuel(numeroSerie): CodeQR
    + verifierDoublon(ids)
    + bloquer(qrId, motif, utilisateurId)
    + regenerer(produitId, utilisateurId)
    + activerQrPhysique(dto, photo, …)
    + exporterPlanchePdf(lotId): Tampon
    + exporterSelectionPdf(ids, …): Tampon
    + listerPourEntreprise(…): CodeQR[]
}


enum StatutConformite {
    EN_ATTENTE
    CONFORME
    VALIDE
    NON_CONFORME
    NON_CONFORME_MINEUR
    NON_CONFORME_MAJEUR
}


enum StatutStock {
    EN_ATTENTE
    EN_STOCK
    BLOQUE
    DISTRIBUE
    SOUS_GARANTIE
    REFORME
}


enum StatutVenteProduit {
    VENTE_FINALE
    VENTE_A_REVENDEUR
    VENTE_FINALE_PAR_REVENDEUR
}


enum StatutCodeQr {
    NON_ATTRIBUE
    ACTIVE
    BLOQUE
    DISTRIBUE
}


class Entrepot <<externe>>


Entrepot "1" <-down- "0..*" Produit : stocké dans
Produit "0..1" -right- "0..1" CodeQR : QR associé
Produit .down.> StatutConformite
Produit .down.> StatutStock
Produit .down.> StatutVenteProduit
CodeQR .down.> StatutCodeQr

@enduml
```

---

## 5. Entrepôts et pièces justificatives

Entrepôts géolocalisés (synchronisés avec Dolibarr), affectation des produits aux entrepôts et pièces justificatives (photos, factures) rattachées aux mouvements.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module : Entrepôts et pièces justificatives
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Entrepot {
    + id: UUID
    + code: texte
    + nom: texte
    + libelle_lieu: texte
    + description: texte
    + est_par_defaut: booléen
    + id_entrepot_dolibarr: texte
    + region: texte
    + district: texte
    + commune: texte
    + adresse: texte
    + latitude: réel
    + longitude: réel
    + stock_disponible: entier
    + alerte_regularisation_stock: booléen
    + est_actif: booléen
    --
    + ajusterStock(delta)
    + creer(dto, acteurId): Entrepot
    + mettreAJour(id, dto, acteurId): Entrepot
    + obtenirMonStock(utilisateur)
}


class PiecePreuve {
    + id: UUID
    + type_source: TypeSourcePiecePreuve
    + url_fichier: texte
    + type_mime: texte
    + distribution_id: UUID
    + vente_id: UUID
    + retour_id: UUID
    + rebut_id: UUID
    + source_type: texte
    + source_id: UUID
    + date_capture: Date
}


enum TypeSourcePiecePreuve {
    DISTRIBUTION
    VENTE
    RETOUR
    REBUT
}


class Produit <<externe>>

class Organisation <<externe>>

class Utilisateur <<externe>>

class Distribution <<externe>>

class Vente <<externe>>

class Retour <<externe>>

class Rebut <<externe>>


Entrepot "1" o-up- "0..*" Produit : produits stockés
Entrepot "0..*" -up- "0..*" Organisation : organisations autorisées
Entrepot "0..1" <-up- "0..*" Utilisateur : rattachement
Distribution "0..1" o-down- "0..*" PiecePreuve : preuves
Vente "0..1" o-down- "0..*" PiecePreuve : preuves
Retour "0..1" o-down- "0..*" PiecePreuve : preuves
Rebut "0..1" o-down- "0..*" PiecePreuve : preuves
PiecePreuve .right.> TypeSourcePiecePreuve

note bottom of PiecePreuve
source_type / source_id constituent
un lien polymorphique ; une seule
des clés distribution_id, vente_id,
retour_id, rebut_id est renseignée.
end note

@enduml
```

---

## 6. Distribution, bénéficiaires et projets

Distribution des produits aux ménages (gratuite ou subventionnée), ménages bénéficiaires et projets rattachés aux ministères et bailleurs, avec quotas régionaux.

### 6.1 Distribution et bénéficiaires

Distribution gratuite ou subventionnée et ménages bénéficiaires.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 6.1 : Distribution et bénéficiaires
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Distribution {
    + id: UUID
    + canal: CanalDistribution
    + produit_id: UUID
    + menage_id: UUID
    + beneficiaire: texte
    + nom_beneficiaire: texte
    + prenom_beneficiaire: texte
    + piece_identite: texte
    + nom_projet: texte
    + type_projet: texte
    + responsable_financement: texte
    + responsable_distributeur: texte
    + region: texte
    + commune: texte
    + district: texte
    + localite: texte
    + prix: réel
    + statut_paiement: StatutPaiementDistribution
    + latitude: réel
    + longitude: réel
    + precision_gps: réel
    + facture_paiement_url: texte
    + date_capture_appareil: Date
    + date_distribution: Date
    + statut_synchro: StatutSynchronisationDolibarr
    + erreur_synchro: texte
    --
    + creer(dto, fichiers, …): Distribution
    + lister(canal, region, …): Distribution[]
    + listerProjetsDisponibles()
    + listerProduitsDisponibles()
    + listerMenagesDisponibles(projetId)
}


class Beneficiaire {
    + id: UUID
    + nom_chef_menage: texte
    + sexe: texte
    + nombre_personnes: entier
    + nombre_adultes: entier
    + nombre_enfants: entier
    + situation_professionnelle: texte
    + cin: texte
    + telephone: texte
    + adresse: texte
    + region: texte
    + district: texte
    + commune: texte
    + village: texte
    + latitude: réel
    + longitude: réel
    + source_energie: texte
    + numero_serie: texte
    + canal: CanalMenage
    + statut_vente: StatutVenteMenage
    + type_operation: TypeOperationMenage
    + achat_validee: booléen
    + produit_id: UUID
    + distribution_id: UUID
    + projet_id: UUID
    + lot_import_id: UUID
    --
    + lister()
    + modifier(id, dto, utilisateurId)
    + supprimer(id, utilisateurId)
    + exporterExcel(): Tampon
}


enum CanalDistribution {
    GRATUIT
    SUBVENTIONNE
}


enum StatutPaiementDistribution {
    NON_APPLICABLE
    EN_ATTENTE
    PAYE
}


enum StatutSynchronisationDolibarr {
    EN_ATTENTE
    SYNCHRONISEE
    NON_APPLICABLE
}


enum CanalMenage {
    NON_DEFINI
    VENTE
    DISTRIBUTION
}


enum StatutVenteMenage {
    NON_VALIDEE
    VALIDEE
}


enum TypeOperationMenage {
    VENTE
    DISTRIBUTION
}


class Produit <<externe>>

class PiecePreuve <<externe>>


Produit "1" -down- "0..1" Distribution : distribué
Beneficiaire "0..*" -up-> "0..1" Produit : produit
Distribution "0..*" -right-> "0..1" Beneficiaire : ménage
Distribution "0..1" o-left- "0..*" PiecePreuve : preuves
Distribution .down.> CanalDistribution
Distribution .down.> StatutPaiementDistribution
Distribution .down.> StatutSynchronisationDolibarr
Beneficiaire .right.> CanalMenage
Beneficiaire .right.> StatutVenteMenage
Beneficiaire .right.> TypeOperationMenage

note bottom of Beneficiaire
Beneficiaire.distribution_id et
Projet.distribution_id référencent
également Distribution.
end note

@enduml
```

### 6.2 Projets et quotas régionaux

Projets rattachés aux ministères et bailleurs, avec quotas par région.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 6.2 : Projets et quotas régionaux
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Projet {
    + id: UUID
    + titre: texte
    + description: texte
    + regions: texte[]
    + ministere_id: UUID
    + nom_ministere: texte
    + bailleur_id: UUID
    + nom_bailleur: texte
    + distribution_id: UUID
    + date_distribution_prevue: Date
    + date_debut_distribution: Date
    + date_fin_distribution: Date
    + statut_delai: StatutDelaiProjet
    + hors_fenetre_distribution: booléen
    --
    + creer(dto): Projet
    + modifier(id, dto): Projet
    + calculerCompteARebours(projet, …)
    + evaluerStatutQuotaRegion(quotaRegion, …)
}


class ProjetRegion {
    + id: UUID
    + projet_id: UUID
    + region: texte
    + quota_foyers: entier
    + foyers_distribues: entier
    + quota_atteint: booléen
    --
    + taux_realisation(): nombre
}


enum StatutDelaiProjet {
    A_TEMPS
    APPROCHE_ECHEANCE
    EN_RETARD
}


class Organisation <<externe>>

class Beneficiaire <<externe>>


Organisation "0..1" <-up- "0..*" Projet : ministère
Organisation "0..1" <-up- "0..*" Projet : bailleur
Beneficiaire "0..*" -right-> "0..1" Projet : projet
Projet "1" *-down- "0..*" ProjetRegion : quotas
Projet .right.> StatutDelaiProjet

@enduml
```

---

## 7. Ventes

Ventes terrain en trois canaux : vente à un revendeur, vente à un ménage par l'agent terrain, vente à un ménage par le revendeur ; avec lignes de produits vendus, paiement, GPS et preuves.

### 7.1 Vente

Vente (trois canaux), paiement, GPS, acteurs et preuves.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 7.1 : Vente
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Vente {
    + id: UUID
    + type_vente: TypeVente
    + vendeur_agent_id: UUID
    + revendeur_cree_id: UUID
    + menage_id: UUID
    + qr_code_foyer: texte
    + nom_acheteur: texte
    + telephone_acheteur: texte
    + adresse_village_fokontany: texte
    + taille_menage: entier
    + prix_unitaire: décimal
    + montant_total: décimal
    + moyen_paiement: MoyenPaiementVente
    + statut_paiement: StatutPaiementVente
    + latitude: réel
    + longitude: réel
    + region: texte
    + facture_paiement_url: texte
    + date_vente: Date
    --
    + creerVenteRevendeur(dto, agentId)
    + creerVenteMenageAgent(dto, agentId, …)
    + creerVenteMenageRevendeur(dto, …)
    + listerVentes(typeVente): Vente[]
    + persisterPhotosVente(fichiers): texte[]
}


enum TypeVente {
    VENTE_REVENDEUR
    VENTE_MENAGE_AGENT
    VENTE_MENAGE_REVENDEUR
}


enum MoyenPaiementVente {
    ESPECES
    ARGENT_MOBILE
    VIREMENT
    AUTRE
}


enum StatutPaiementVente {
    PAYE
}


class Utilisateur <<externe>>

class Beneficiaire <<externe>>

class PiecePreuve <<externe>>

class "Utilisateur (revendeur)" as UtilisateurRev <<externe>>


Vente "*" -up-> "1" Utilisateur : vendeur
Vente "*" -up-> "0..1" UtilisateurRev : revendeur
Vente "*" -left-> "0..1" Beneficiaire : ménage
Vente "0..1" o-right- "0..*" PiecePreuve : preuves
Vente .down.> TypeVente
Vente .down.> MoyenPaiementVente
Vente .down.> StatutPaiementVente

@enduml
```

### 7.2 Lignes de vente

Lignes de produits vendus, rattachées au produit et à son code QR.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 7.2 : Lignes de vente
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class VenteProduit {
    + id: UUID
    + vente_id: UUID
    + produit_id: UUID
    + code_qr_id: UUID
    + numero_serie: texte
    + quantite: entier
    + prix_unitaire: texte
}


class Vente <<externe>>

class Produit <<externe>>

class CodeQR <<externe>>


Vente "1" *-down- "1..*" VenteProduit : lignes
VenteProduit "*" -left-> "1" Produit : produit
VenteProduit "*" -right-> "0..1" CodeQR : QR

@enduml
```

---

## 8. SAV : retours, rebuts et remplacements

Retour en stock, mise au rebut et remplacement d'un produit, avec agent, entrepôt, GPS et preuves.

### 8.1 Retour et rebut

Retour en stock et mise au rebut d'un produit.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 8.1 : Retour et rebut
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Retour {
    + id: UUID
    + produit_id: UUID
    + agent_id: UUID
    + entrepot_id: UUID
    + motif: texte
    + latitude: réel
    + longitude: réel
    + region: texte
    + date_retour: Date
    --
    + creerRetour(dto, fichiers, …): Retour
    + listerRetours(): Retour[]
}


class Rebut {
    + id: UUID
    + produit_id: UUID
    + agent_id: UUID
    + entrepot_id: UUID
    + motif: texte
    + latitude: réel
    + longitude: réel
    + region: texte
    + date_rebut: Date
    --
    + creerRebut(dto, fichiers, …): Rebut
    + listerRebuts(): Rebut[]
}


class Produit <<externe>>

class PiecePreuve <<externe>>


Retour "*" -up-> "1" Produit : produit
Rebut "*" -up-> "1" Produit : produit
Retour "0..1" o-down- "0..*" PiecePreuve : preuves
Rebut "0..1" o-down- "0..*" PiecePreuve : preuves

note right of Rebut
agent_id → Utilisateur ;
entrepot_id → Entrepot
(identiques pour Retour et Rebut)
end note

@enduml
```

### 8.2 Remplacement

Remplacement d'un produit pour un ménage, avec garantie éventuelle.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 8.2 : Remplacement
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Remplacement {
    + id: UUID
    + ancien_produit_id: UUID
    + nouveau_produit_id: UUID
    + menage_id: UUID
    + vente_id: UUID
    + agent_id: UUID
    + entrepot_id: UUID
    + sous_garantie: booléen
    + prix: décimal
    + prix_indicatif: décimal
    + motif: texte
    + latitude: réel
    + longitude: réel
    + region: texte
    + date_remplacement: Date
    --
    + creerRemplacement(dto, …): Remplacement
    + listerRemplacements(): Remplacement[]
}


class Produit <<externe>>

class "Produit (neuf)" as ProduitNeuf <<externe>>

class Beneficiaire <<externe>>

class Vente <<externe>>


Remplacement "*" -up-> "1" Produit : ancien
Remplacement "*" -up-> "1" ProduitNeuf : nouveau
Remplacement "*" -down-> "0..1" Beneficiaire : ménage
Remplacement "*" -down-> "0..1" Vente : vente

note right of Remplacement
agent_id → Utilisateur ;
entrepot_id → Entrepot
end note

@enduml
```

---

## 9. Garanties et suivi d'usage

Garantie d'un produit remis à un bénéficiaire et fiches de suivi d'usage SAV (utilisation ou incident, sensibilisation, satisfaction).

### 9.1 Garanties

Garantie d'un produit remis à un bénéficiaire.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 9.1 : Garanties
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Garantie {
    + id: UUID
    + produit_id: UUID
    + beneficiaire_id: UUID
    + utilisateur_id: UUID
    + date_activation: Date
    + date_expiration: Date
    + statut: StatutGarantie
    + pourcentage_restant: réel
    --
    + calculerPourcentage(…): nombre
    + activerGarantiePourProduit(…): Garantie
    + obtenirParNumeroSerie(numero)
    + listerGaranties(): Garantie[]
}


enum StatutGarantie {
    ACTIF
    EXPIREE
}


class Produit <<externe>>

class Beneficiaire <<externe>>

class Utilisateur <<externe>>


Produit "1" -down- "0..1" Garantie : couvert par
Garantie "*" -left-> "0..1" Beneficiaire : ménage
Garantie "*" -right-> "0..1" Utilisateur : acheteur
Garantie .down.> StatutGarantie

@enduml
```

### 9.2 Suivi d'usage

Fiches de suivi d'usage SAV (utilisation ou incident, sensibilisation, satisfaction).

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 9.2 : Suivi d'usage
left to right direction
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class SuiviUsageSAV {
    + id: UUID
    + produit_id: UUID
    + agent_id: UUID
    + type_beneficiaire: TypeBeneficiaireSuivi
    + menage_id: UUID
    + vente_id: UUID
    + id_menage: texte
    + nom_menage: texte
    + sensibilisation_realisee: booléen
    + categorie_suivi: CategorieSuiviUsage
    + detail_utilisation: DetailUtilisationSAV
    + detail_incident: DetailIncidentSAV
    + satisfaction_etoiles: entier
    + latitude: réel
    + longitude: réel
    + date_suivi: Date
    --
    + creerSuiviUsage(dto, agentId)
    + arbitrerSuiviUsage(suiviId, decision, …)
    + obtenirStatistiques()
}


enum TypeBeneficiaireSuivi {
    MENAGE
    ACHETEUR
}


enum CategorieSuiviUsage {
    UTILISATION
    INCIDENT
}


enum DetailUtilisationSAV {
    MAUVAISES_PRATIQUES
    JAMAIS_UTILISE
    UTILISE_REGULIEREMENT_PARTIELLEMENT
}


enum DetailIncidentSAV {
    CASSE
    DEFAUT_FABRICATION
    INADAPTATION_MARMITES_LOCALES
    POIGNEE_DESSERREE
    ALLUMAGE_DIFFICILE
}


class Produit <<externe>>

class Utilisateur <<externe>>

class Beneficiaire <<externe>>

class Vente <<externe>>


SuiviUsageSAV "*" --> "1" Produit : produit
SuiviUsageSAV "*" --> "1" Utilisateur : agent
SuiviUsageSAV "*" --> "0..1" Beneficiaire : ménage
SuiviUsageSAV "*" --> "0..1" Vente : vente
SuiviUsageSAV ..> TypeBeneficiaireSuivi
SuiviUsageSAV ..> CategorieSuiviUsage
SuiviUsageSAV ..> DetailUtilisationSAV
SuiviUsageSAV ..> DetailIncidentSAV

@enduml
```

---

## 10. Alertes et anomalies

Registre des anomalies et alertes de gravité et de couleur variables. Les références vers les autres modules sont stockées comme simples UUID (aucune relation ORM directe), d'où l'absence d'associations entre classes.

### 10.1 Anomalies

Registre des anomalies (AlerteAnomalie).

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 10.1 : Anomalies
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class AlerteAnomalie {
    + id: UUID
    + type_anomalie: texte
    + gravite: GraviteAlerte
    + niveau_gravite: texte
    + couleur: CouleurAlerte
    + statut: StatutAlerte
    + description: texte
    + date_detection: Date
    + date_resolution: Date
    + traitee_le: Date
    + code_qr_id: UUID
    + numero_serie: texte
    + produit_id: UUID
    + mouvement_id: UUID
    + mouvement_type: texte
    + metadonnees: json
    --
    + declencherAlerte(…): AlerteAnomalie
    + obtenirAlertes(…): AlerteAnomalie[]
    + obtenirAlerteParId(id): AlerteAnomalie
    + changerStatut(id, …): AlerteAnomalie
    + traiter(id): AlerteAnomalie
    + enregistrerAnomalie(…): AlerteAnomalie
    + enregistrerManquePreuveFacture(…)
}


enum GraviteAlerte {
    FAIBLE
    MOYENNE
    GRAVE
}


enum CouleurAlerte {
    VERT
    ORANGE
    JAUNE
    ROUGE
}


enum StatutAlerte {
    OUVERTE
    EN_COURS
    RESOLUE
    TRAITEE
}


enum TypeAnomalie {
    DOUBLON_QR
    DOUBLON_QR_CODE
    QR_CODE_INCONNU
    LOT_INSUFFISANT
    STOCK_NEGATIF
    MANQUE_PREUVE_FACTURE
    COLLISION_PRODUIT
    CHARGE_UTILE_CORROMPUE
    ACTIVATION_NON_AUTORISEE
}



AlerteAnomalie .left.> GraviteAlerte
AlerteAnomalie .left.> CouleurAlerte
AlerteAnomalie .right.> StatutAlerte
AlerteAnomalie .right.> TypeAnomalie

note bottom of AlerteAnomalie
Références code_qr_id, produit_id et
mouvement_id stockées comme UUID ;
aucune relation ORM directe.
end note

@enduml
```

### 10.2 Alertes

Alertes de gravité et de couleur variables (Alerte).

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module 10.2 : Alertes
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class Alerte {
    + id: UUID
    + type_anomalie: texte
    + gravite: GraviteAlerte
    + niveau_gravite: texte
    + couleur: CouleurAlerte
    + statut: StatutAlerte
    + description: texte
    + notification_superadmin_envoyee: booléen
    + date_notification_superadmin: Date
    + code_qr_id: UUID
    + numero_serie: texte
    + produit_id: UUID
    + metadonnees: json
    + date_detection: Date
    + date_resolution: Date
    --
    + emettreNotificationPrioritaireSuperadmin(…)
    + marquerCommeTraite(parametres)
    + mettreAJourStatut(prochainStatut, …)
    + creerAlerte(entree): Alerte
    + changerStatut(id, statut): Alerte
}


enum GraviteAlerte {
    FAIBLE
    MOYENNE
    GRAVE
}


enum CouleurAlerte {
    VERT
    ORANGE
    JAUNE
    ROUGE
}


enum StatutAlerte {
    OUVERTE
    EN_COURS
    RESOLUE
    TRAITEE
}



Alerte .left.> GraviteAlerte
Alerte .left.> CouleurAlerte
Alerte .right.> StatutAlerte

note bottom of Alerte
Références code_qr_id et produit_id
stockées comme UUID ; aucune
relation ORM directe.
end note

@enduml
```

---

## 11. Audit et notifications

Journal d'audit des actions des utilisateurs et notifications adressées aux utilisateurs.

```plantuml
@startuml
!include https://static.visual-paradigm.com/web/resources/plantuml-stdlib/themes/rose.puml
title Module : Audit et notifications
skinparam classAttributeIconSize 0
skinparam linetype ortho
skinparam nodesep 60
skinparam ranksep 80
skinparam defaultFontSize 13
skinparam classAttributeFontSize 12
hide empty members

class JournalAudit {
    + id: UUID
    + utilisateur_id: UUID
    + action: texte
    + entite: texte
    + id_entite: texte
    + organisation_id: UUID
    + adresse_ip: texte
    + agent_utilisateur: texte
    + details: json
    + date_creation: Date
    --
    + journaliser(parametres): JournalAudit
}


class Notification {
    + id: UUID
    + destinataire_id: UUID
    + type: texte
    + niveau: NiveauNotification
    + titre: texte
    + message: texte
    + lien: texte
    + metadonnees: json
    + cle_dedup: texte
    + lue_le: Date
    + effacee_le: Date
    + date_creation: Date
    --
    + emettre(cible, contenu): nombre
    + marquerLue(…): Notification
    + compterNonLues(utilisateurId): nombre
}


enum NiveauNotification {
    critique
    importante
    info
    succes
}


class Utilisateur <<externe>>


Utilisateur "0..1" <-down- "0..*" JournalAudit : auteur
Utilisateur "1" .down. "0..*" Notification : destinataire (UUID)
Notification .down.> NiveauNotification

@enduml
```

---

## Annexe : correspondance avec les identifiants du code

Les diagrammes sont entièrement rédigés en français. Cette annexe donne, pour chaque identifiant anglais du code (`apps/api/src/modules`) traduit dans les diagrammes, le nom français utilisé. Les identifiants déjà français (par exemple `Produit`, `numero_serie`, `creerVenteRevendeur`) sont repris tels quels.

### Classes et énumérations

| Identifiant du code | Nom dans le diagramme |
|---|---|
| `AgentType` | `TypeAgent` |
| `AuditLog` | `JournalAudit` |
| `CompanyProfile` | `ProfilEntreprise` |
| `DonorProfile` | `ProfilBailleur` |
| `MinistryProfile` | `ProfilMinistere` |
| `Organization` | `Organisation` |
| `OrganizationType` | `TypeOrganisation` |
| `PasswordResetToken` | `JetonReinitialisation` |
| `PlanFeature` | `FonctionnalitePlan` |
| `ResultatGenerationBatch` | `ResultatGenerationLot` |
| `RoleName` | `NomRole` |
| `Subscription` | `Souscription` |
| `SubscriptionFeature` | `FonctionnaliteAbonnement` |
| `SubscriptionPlan` | `PlanAbonnement` |
| `SubscriptionStatus` | `StatutSouscription` |
| `User` | `Utilisateur` |
| `UserSession` | `SessionUtilisateur` |
| `VerificationDoublonResultDto` | `ResultatVerificationDoublon` |

### Attributs

| Identifiant du code | Nom dans le diagramme |
|---|---|
| `accreditationCode` | `code_accreditation` |
| `address` | `adresse` |
| `agentType` | `type_agent` |
| `autoRenew` | `renouvellement_auto` |
| `code_pin_hash` | `code_pin_empreinte` |
| `contactResponsable` | `contact_responsable` |
| `countryOfOrigin` | `pays_origine` |
| `createdAt` | `date_creation` |
| `currency` | `devise` |
| `department` | `departement` |
| `doitChangerMotDePasse` | `doit_changer_mot_de_passe` |
| `dolibarrTiersId` | `id_tiers_dolibarr` |
| `dolibarr_sync_error` | `erreur_synchro` |
| `dolibarr_sync_status` | `statut_synchro` |
| `dolibarr_warehouse_id` | `id_entrepot_dolibarr` |
| `durationMonths` | `duree_mois` |
| `endDate` | `date_fin` |
| `entity` | `entite` |
| `entityId` | `id_entite` |
| `entrepotId` | `entrepot_id` |
| `expiresAt` | `date_expiration` |
| `featureId` | `fonctionnalite_id` |
| `firstName` | `prenom` |
| `formeJuridique` | `forme_juridique` |
| `fundingFocus` | `axe_financement` |
| `industrySector` | `secteur_activite` |
| `ipAddress` | `adresse_ip` |
| `isActive` | `est_actif` |
| `isEnabled` | `est_activee` |
| `isRevoked` | `est_revoquee` |
| `isSuspended` | `est_suspendu` |
| `isSystem` | `est_systeme` |
| `is_default` | `est_par_defaut` |
| `jurisdiction` | `juridiction` |
| `label` | `libelle` |
| `lastLoginAt` | `derniere_connexion` |
| `lastName` | `nom` |
| `limitValue` | `valeur_limite` |
| `metadata` | `metadonnees` |
| `name` | `nom` |
| `organizationId` | `organisation_id` |
| `passwordHash` | `empreinte_mot_de_passe` |
| `permissionId` | `permission_id` |
| `phone` | `telephone` |
| `phoneNumber` | `numero_telephone` |
| `planId` | `plan_id` |
| `price` | `prix` |
| `refreshTokenHash` | `empreinte_jeton_rafraichissement` |
| `registrationNumber` | `numero_immatriculation` |
| `resource` | `ressource` |
| `responsableNom` | `responsable_nom` |
| `roleId` | `role_id` |
| `startDate` | `date_debut` |
| `status` | `statut` |
| `subRole` | `sous_role` |
| `taxId` | `identifiant_fiscal` |
| `tokenHash` | `empreinte_jeton` |
| `totalCommittedFunding` | `financement_total_engage` |
| `usedAt` | `utilise_le` |
| `userAgent` | `agent_utilisateur` |
| `userId` | `utilisateur_id` |
| `username` | `nom_utilisateur` |
| `website` | `site_web` |

### Fonctions

| Identifiant du code | Nom dans le diagramme |
|---|---|
| `changePassword` | `changerMotDePasse` |
| `create` | `creer` |
| `createByAdmin` | `creerParAdmin` |
| `createEnterpriseWithManager` | `creerEntrepriseAvecResponsable` |
| `createPlan` | `creerPlan` |
| `createSession` | `creerSession` |
| `createSubscription` | `creerSouscription` |
| `executerPipelineImport` | `executerChaineImport` |
| `genererBatch` | `genererLot` |
| `getRolePermissions` | `obtenirPermissionsRole` |
| `hasActiveFeature` | `aFonctionnaliteActive` |
| `log` | `journaliser` |
| `login` | `connecter` |
| `loginByPin` | `connecterParPin` |
| `logout` | `deconnecter` |
| `previsualiserBatch` | `previsualiserLot` |
| `refresh` | `rafraichir` |
| `renewSubscription` | `renouvelerSouscription` |
| `revokeAllUserSessions` | `revoquerToutesSessions` |
| `revokeSession` | `revoquerSession` |
| `rotateSession` | `remplacerSession` |
| `update` | `mettreAJour` |
| `updatePassword` | `mettreAJourMotDePasse` |

### Paramètres

| Identifiant du code | Nom dans le diagramme |
|---|---|
| `authorId` | `auteurId` |
| `buffer` | `tampon` |
| `channel` | `canal` |
| `durationMonths` | `dureeMois` |
| `featureCode` | `codeFonctionnalite` |
| `input` | `entree` |
| `ipAddress` | `adresseIp` |
| `manager` | `gestionnaire` |
| `newPasswordHash` | `nouvelleEmpreinteMotDePasse` |
| `newRefreshToken` | `nouveauJetonRafraichissement` |
| `oldRefreshToken` | `ancienJetonRafraichissement` |
| `organizationId` | `organisationId` |
| `params` | `parametres` |
| `query` | `requete` |
| `referenceDate` | `dateReference` |
| `refreshToken` | `jetonRafraichissement` |
| `regionQuota` | `quotaRegion` |
| `subscriptionId` | `souscriptionId` |
| `user` | `utilisateur` |
| `userId` | `utilisateurId` |

### Types et valeurs d'énumération

| Identifiant du code | Nom dans le diagramme |
|---|---|
| `string` | `texte` |
| `boolean` | `booléen` |
| `int` | `entier` |
| `float` | `réel` |
| `decimal` | `décimal` |
| `number` | `nombre` |
| `void` | (type de retour non affiché) |
| `Buffer` | `Tampon` |
| `CORRUPTED_PAYLOAD` | `CHARGE_UTILE_CORROMPUE` |
| `UNAUTHORIZED_ACTIVATION` | `ACTIVATION_NON_AUTORISEE` |
