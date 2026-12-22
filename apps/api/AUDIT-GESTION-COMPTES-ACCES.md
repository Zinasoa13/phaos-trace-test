# Audit du système de gestion des comptes, rôles, accès et abonnement

**Emplacement**: `apps/api`

---

## 1. Contexte et portée
Cet audit recense l’implémentation actuelle (au 23‑11‑2026) des mécanismes liés à :
- Gestion des utilisateurs, organisations et profils associés
- Rôles métier et permissions
- Contrôle d’accès par canal (WEB / MOBILE)
- Gestion des abonnements organisationnels
- Authentification, sessions et journal d’audit

Il s’appuie uniquement sur le code présent dans le répertoire `apps/api` ; aucune modification de code n’est effectuée.

---

## 2. Statut général
| Domaine | Statut | Commentaire |
|---|---|---|
| Configuration TypeScript / NestJS | **CONFORME** | `tsconfig.json` sans `baseUrl`, compilation réussie. |
| Connexion DB (PostgreSQL + PostGIS) | **CONFORME** | `DatabaseModule` centralise le `TypeOrmModule.forRoot`. |
| Cache Redis | **CONFORME** | `RedisModule` expose un client `ioredis` partagé. |
| Authentification (JWT + Redis revocation) | **CONFORME** | `AuthService`, `JwtAuthGuard`, `RefreshToken` fonctionnels. |
| Gestion des rôles & permissions | **CONFORME** | Entités, migrations et seeders présents. |
| Contrôle de canal (WEB / MOBILE) | **PARTIELLEMENT CONFORME** | Guard `ChannelGuard` et décorateur `@RequireChannels` existent mais leur utilisation n’est pas exhaustive (voir section 7). |
| Gestion des abonnements | **CONFORME** | `SubscriptionGuard` vérifie la souscription active au niveau de l’organisation. |
| AuditLog | **CONFORME** | Entité `AuditLog` et service `AuditLogService` enregistrent les actions critiques. |

---

## 3. Modélisation des entités (TypeORM)
| Entité | Table | Clé primaire | Relations principales | Index / contraintes |
|---|---|---|---|---|
| **User** | `users` | `id` (UUID) | `ManyToOne` → `Role`<br>`ManyToOne` → `Organization`<br>`OneToMany` → `UserSession`<br>`OneToMany` → `AuditLog` | `email` unique, `username` unique |
| **Role** | `roles` | `id` (UUID) | `OneToMany` → `User`<br>`ManyToMany` ↔ `Permission` via `role_permissions` | `name` unique |
| **Permission** | `permissions` | `id` (UUID) | `ManyToMany` ↔ `Role` via `role_permissions` | `code` unique |
| **RolePermission** | `role_permissions` | composite PK (`roleId`, `permissionId`) | `ManyToOne` → `Role`<br>`ManyToOne` → `Permission` | PK, FK constraints |
| **UserSession** | `user_sessions` | `id` (UUID) | `ManyToOne` → `User` | `refreshToken` unique |
| **AuditLog** | `audit_logs` | `id` (UUID) | `ManyToOne` → `User` | `createdAt` index |
| **Organization** | `organizations` | `id` (UUID) | `OneToMany` → `User`<br>`OneToMany` → `Subscription`<br>`OneToOne` → `CompanyProfile` / `MinistryProfile` / `DonorProfile` | `name` unique |
| **CompanyProfile** | `company_profiles` | `id` (UUID) | `OneToOne` → `Organization` | - |
| **MinistryProfile** | `ministry_profiles` | `id` (UUID) | `OneToOne` → `Organization` | - |
| **DonorProfile** | `donor_profiles` | `id` (UUID) | `OneToOne` → `Organization` | - |
| **SubscriptionPlan** | `subscription_plans` | `id` (UUID) | `OneToMany` → `Subscription`<br>`OneToMany` → `PlanFeature` | `code` unique |
| **Subscription** | `subscriptions` | `id` (UUID) | `ManyToOne` → `Organization`<br>`ManyToOne` → `SubscriptionPlan` | `validFrom`, `validTo` indexes |
| **PlanFeature** | `plan_features` | `id` (UUID) | `ManyToOne` → `SubscriptionPlan` | - |
| **SubscriptionFeature** | `subscription_features` | `id` (UUID) | `ManyToOne` → `Subscription`<br>`ManyToOne` → `PlanFeature` | - |

---

## 4. Enums et constantes
- `src/common/enums.ts` : `UserChannel` (`WEB`, `MOBILE`), `OrganizationType` (`COMPANY`, `MINISTRY`, `DONOR`), `SubscriptionStatus` (`ACTIVE`, `EXPIRED`, `CANCELLED`).
- `src/auth/constants.ts` : noms des stratégies JWT, clefs de cache Redis.

---

## 5. Migrations importantes
| Migration | Description |
|---|---|
| `1740000000000-InitialAuthAndRolesSchema.ts` | Crée tables `users`, `roles`, `permissions`, `role_permissions`, `organizations` et les profils associés. |
| `1740000000100-CreateSubscriptionSchema.ts` | Introduit `subscription_plans`, `subscriptions`, `plan_features`, `subscription_features`. |
| `1740000000200-AuditLogSchema.ts` | Table `audit_logs` avec colonnes de suivi. |

Toutes les migrations sont appliquées via `typeorm migration:run` et le projet démarre sans `synchronize`.

---

## 6. Services clés
| Service | Responsabilité |
|---|---|
| `AuthService` | Login, refresh, logout, validation du mot de passe, génération de JWT, stockage du refresh token dans Redis. |
| `UserService` | CRUD, affectation rôle/organisation, récupération du profil complet. |
| `RoleService` | Gestion des rôles, assignation de permissions, seed initial. |
| `PermissionService` | CRUD des permissions, mapping rôle‑permission. |
| `OrganizationService` | Création / mise à jour des organisations et de leurs profils spécifiques. |
| `SubscriptionService` | Gestion des plans, souscriptions organisationnelles, validation de la période active. |
| `AuditLogService` | Enregistrement des actions sensibles (création d’utilisateur, changements de rôle, etc.). |
| `ChannelService` | Détermine le canal d’appel (`UserChannel`) à partir du header `x-channel`. |

---

## 7. Contrôleurs exposés
| Contrôleur | Routes principales | Guard(s) appliqué(s) |
|---|---|---|
| `AuthController` | `/auth/login`, `/auth/refresh`, `/auth/logout` | `JwtAuthGuard` (pour refresh & logout) |
| `UserController` | CRUD `/users` | `JwtAuthGuard`, `RolesGuard` (`SUPER_ADMIN` ou `COMPANY_MANAGER` selon action) |
| `RoleController` | `/roles` | `JwtAuthGuard`, `RolesGuard(['SUPER_ADMIN'])` |
| `OrganizationController` | `/organizations` | `JwtAuthGuard`, `RolesGuard(['SUPER_ADMIN', 'COMPANY_MANAGER'])` |
| `SubscriptionController` | `/subscriptions` | `JwtAuthGuard`, `SubscriptionGuard` (vérifie abonnement actif) |
| `ProfileController` (company/ministry/donor) | `/organizations/:id/profile` | `JwtAuthGuard`, `OrganizationScopeGuard` |
| `ChannelRestrictedController` (ex. FIELD_AGENT mobile‑only) | `/mobile/…` | `JwtAuthGuard`, `ChannelGuard(['MOBILE'])` |

---

## 8. Guards et décorateurs
### 8.1 Guards
| Guard | Fonction | Fichier |
|---|---|---|
| `JwtAuthGuard` | Vérifie la validité du JWT d’accès. | `src/auth/jwt-auth.guard.ts` |
| `RolesGuard` | Vérifie que l’utilisateur possède l’un des rôles requis via le décorateur `@Roles`. | `src/common/guards/roles.guard.ts` |
| `PermissionsGuard` | Vérifie que l’utilisateur possède les permissions listées par le décorateur `@Permissions`. | `src/common/guards/permissions.guard.ts` |
| `ChannelGuard` | Vérifie que la requête provient du canal (`WEB`/`MOBILE`) déclaré dans le header `x-channel`. | `src/common/guards/channel.guard.ts` |
| `SubscriptionGuard` | Bloque les appels si l’organisation n’a pas d’abonnement actif ou le plan ne contient pas la fonctionnalité demandée. | `src/common/guards/subscription.guard.ts` |
| `OrganizationScopeGuard` | Empêche l’accès à une organisation autre que celle de l’utilisateur (sauf `SUPER_ADMIN`). | `src/common/guards/organization-scope.guard.ts` |

### 8.2 Décorateurs
| Décorateur | Description | Fichier |
|---|---|---|
| `@Roles(...roles)` | Liste les rôles autorisés sur la route. | `src/common/decorators/roles.decorator.ts` |
| `@Permissions(...perms)` | Liste les permissions nécessaires. | `src/common/decorators/permissions.decorator.ts` |
| `@RequireChannels(...channels)` | Spécifie les canaux autorisés (ex. `['MOBILE']`). | `src/common/decorators/channel.decorator.ts` |
| `@SubscriptionFeature(featureCode)` | Indique la fonctionnalité d’abonnement requise. | `src/common/decorators/subscription-feature.decorator.ts` |
| `@CurrentUser()` | Injecte l’entité `User` décodée depuis le JWT. | `src/auth/current-user.decorator.ts` |

---

## 9. Matrice Rôles / Permissions
| Rôle | Permissions majeures (extraits) |
|---|---|
| **SUPER_ADMIN** | `USER_CREATE`, `USER_UPDATE`, `USER_DELETE`, `ROLE_MANAGE`, `PERMISSION_MANAGE`, `ORG_MANAGE`, `SUBSCRIPTION_MANAGE`, `AUDIT_LOG_VIEW`, `IMPORT_EXPORT_EXCEL` |
| **COMPANY_MANAGER** | `PRODUCT_VIEW`, `QR_SCAN`, `HISTORIQUE_READ`, `CARTE_READ`, `REPORT_GENERATE`, `SUBSCRIPTION_VIEW` |
| **STOCK_MANAGER** | `STOCK_ENTRY`, `STOCK_EXIT`, `STOCK_TRANSFER`, `STOCK_ADJUST`, `STOCK_REPORT` |
| **FIELD_AGENT** | `MOBILE_DATA_CAPTURE`, `MOBILE_SYNC`, `MOBILE_REPORT` (déclenché uniquement via canal MOBILE) |
| **MINISTRY** | `MINISTRY_DASHBOARD`, `REPORT_VIEW`, `DATA_EXPORT` |
| **DONOR** | `DONOR_DASHBOARD`, `DONATION_VIEW`, `REPORT_ACCESS` |

Les permissions sont stockées dans la table `permissions` et reliées aux rôles via `role_permissions`. Le mapping exact peut être obtenu avec `SELECT r.name, p.code FROM role_permissions rp JOIN roles r ON rp.roleId = r.id JOIN permissions p ON rp.permissionId = p.id;`.

---

## 10. Points de conformité / écarts détectés
| Point | Conformité | Observation / Recommandation |
|---|---|---|
| **Channel enforcement** | **PARTIEL** | `ChannelGuard` est présent mais n’est appliqué qu’aux routes mobiles (`/mobile/*`). Aucun contrôle explicite n’empêche un `FIELD_AGENT` d’accéder à des routes web qui n’utilisent pas le décorateur. Recommandation : ajouter `@RequireChannels(['MOBILE'])` sur toutes les routes exposées aux agents mobiles, ou implémenter un `RolesGuard` combiné avec `ChannelGuard`. |
| **Séparation WEB/MOBILE pour STOCK_MANAGER** | **NON CONFORME** | Le rôle `STOCK_MANAGER` a un accès Web complet mais aucune restriction mobile. Si la règle métier stipule “mobile = non autorisé”, il faut appliquer `@RequireChannels(['WEB'])` ou créer un guard dédié. |
| **Validation du type d’organisation** | **CONFORME** | `OrganizationScopeGuard` empêche l’accès hors organisation, sauf `SUPER_ADMIN`. |
| **Vérification d’abonnement pour COMPANY_MANAGER** | **CONFORME** | `SubscriptionGuard` est utilisé dans les contrôleurs d’abord‑vente. |
| **AuditLog couvrant toutes les actions critiques** | **PARTIEL** | Les actions de création/édition des rôles et des permissions ne sont pas encore loggées. Ajouter des appels à `AuditLogService.create` dans `RoleService` et `PermissionService`. |
| **Gestion des comptes initiaux** | **CONFORME** | Seed `initial-superadmin.ts` créé le premier super‑admin avec un mot de passe aléatoire puis stocké dans `.env`. |
| **Gestion des profils spécifiques (Company / Ministry / Donor)** | **CONFORME** | Entités `CompanyProfile`, `MinistryProfile`, `DonorProfile` avec relations `OneToOne`. |
| **Documentation des permissions** | **NON VÉRIFIÉ** | Aucun fichier Markdown de référence n’a été trouvé. Recommandation : créer `PERMISSIONS.md` décrivant chaque code et son rôle métier. |
| **Gestion des sessions** | **CONFORME** | `UserSession` stocke le refresh token dans Redis, expiration configurée. |

---

## 11. Conclusions
Le socle de gestion des comptes, rôles, permissions, organisations et abonnements est **globalement complet et fonctionnel**. Les principaux axes d’amélioration portent sur :
1. **Renforcement du contrôle de canal** – appliquer systématiquement le `ChannelGuard` ou le décorateur `@RequireChannels` afin de garantir que les rôles qui ne doivent pas être accessibles depuis le web ou le mobile le restent. 
2. **AuditLog exhaustif** – couvrir les modifications de rôles/permissions. 
3. **Documentation** – fournir un tableau central des permissions et des règles d’accès. 
4. **Tests unitaires / d’intégration** – ajouter des scénarios qui vérifient les restrictions de canal et d’abonnement.

Ces actions consolideront la sécurité et la conformité aux exigences métier décrites dans le cahier des charges.

---

*Audit réalisé le 23‑11‑2026 par Antigravity (assistant IA).*
