# Dictionnaire officiel des attributs PHAOS TRACE

## Règle générale

- Les valeurs métier exposées par l'API, stockées en base et utilisées dans les interfaces sont exclusivement en français.
- Les anciennes valeurs anglaises ne sont plus acceptées par l'API ni par les guards d'autorisation.
- Les noms techniques internes qui décrivent le framework (TypeScript, TypeORM, HTTP) ne sont pas concernés.

## Rôles

| Ancien identifiant | Identifiant officiel |
|---|---|
| SUPER_ADMIN / SUPERADMIN | SUPERADMIN |
| COMPANY_MANAGER / RESPONSABLE_ENTREPRISE | RESPONSABLE_ENTREPRISE |
| STOCK_MANAGER / RESPONSABLE_STOCK | RESPONSABLE_STOCK |
| FIELD_AGENT / AGENT_TERRAIN | AGENT_TERRAIN |
| MINISTRY | MINISTERE |
| DONOR | BAILLEUR |
| RESELLER | REVENDEUR |
| DISTRIBUTOR | DISTRIBUTEUR |

## Types d'organisation

| Ancien identifiant | Identifiant officiel |
|---|---|
| COMPANY | ENTREPRISE |
| MINISTRY | MINISTERE |
| DONOR | BAILLEUR |
| RESELLER | REVENDEUR |
| DISTRIBUTOR | DISTRIBUTEUR |

## Types d'agents

| Ancien identifiant | Identifiant officiel |
|---|---|
| INTERNAL | INTERNE |
| RESELLER | REVENDEUR |
| DISTRIBUTOR | DISTRIBUTEUR |

## Statuts d'abonnement

| Ancien identifiant | Identifiant officiel |
|---|---|
| ACTIVE | ACTIF |
| EXPIRED | EXPIREE |
| SUSPENDED | SUSPENDU |
| CANCELLED | ANNULEE |

## Entités et attributs métier

| Anglais | Français |
|---|---|
| username | nom_utilisateur |
| password | mot_de_passe |
| firstName | prenom |
| lastName | nom |
| phoneNumber | telephone |
| address | adresse |
| roleId | id_role |
| organizationId / organization | id_organisation / organisation |
| role.name / role.label | role.nom / role.libelle |
| subRole | sous_role |
| agentType | type_agent |
| dolibarrTiersId | dolibarr_tiers_id |
| isActive | est_actif |
| isSuspended | est_suspendu |
| Warehouse | Entrepot |
| Product | Produit |
| Project | Projet |
| Household / Beneficiary | Menage / Beneficiaire |
| Sale | Vente |
| Distribution | Distribution |
| Warranty | Garantie |
| Return | Retour |
| Scrap | Rebut |
| UsageFollowup | SuiviUsage |
| Alert | Alerte |
| status | statut |
| in_stock | en_stock |
| under_warranty | sous_garantie |
| validated | validee |
| not_validated | non_validee |
| paid | payee |
| free | gratuit |
| subsidized | subventionne |
| created_at / createdAt | date_creation |
| updated_at / updatedAt | date_mise_a_jour |
