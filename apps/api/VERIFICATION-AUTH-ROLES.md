# PHAOS TRACE — Guide Complet de Vérification & Recette
## Gestion des Comptes, Rôles, Abonnements et Authentification (NestJS)

Ce document fournit la procédure pas-à-pas pour initialiser, configurer, tester et vérifier l'ensemble du système d'authentification, de contrôle d'accès basé sur les rôles (RBAC), d'isolation des organisations et de gestion du cycle de vie des abonnements de **PHAOS TRACE**.

Toutes les commandes sont compatibles avec **Windows PowerShell** et le monorepo **pnpm**.

---

## 1. Prérequis et Configuration de l'Environnement

### Fichier racine `.env`
Assurez-vous que le fichier `.env` à la racine du monorepo contient les variables d'environnement suivantes :

```dotenv
# Base de données PostgreSQL / PostGIS
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=phaos_admin
POSTGRES_PASSWORD=admin123**
POSTGRES_DB=phaos_trace_db

# Cache et Sessions Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Sécurité & Tokens JWT
JWT_ACCESS_SECRET=phaos_access_secret_token_secure_key_2026_trace
JWT_ACCESS_EXPIRES_IN=30m
JWT_REFRESH_SECRET=phaos_refresh_secret_token_secure_key_2026_trace
JWT_REFRESH_EXPIRES_IN=7d

# Provisioning sécurisé du Super Admin
SUPER_ADMIN_USERNAME=superadmin
SUPER_ADMIN_EMAIL=admin@phaos-trace.org
SUPER_ADMIN_PASSWORD=PhaosAdmin2026!Secure
SUPER_ADMIN_FIRSTNAME=Phaos
SUPER_ADMIN_LASTNAME=Admin

# Application
PORT=3000
NODE_ENV=development
```

---

## 2. Commandes Docker Compose

### Démarrage des conteneurs
Depuis la racine du monorepo :
```powershell
docker compose up -d
```

### Vérification de l'état des conteneurs
```powershell
docker ps --filter "name=phaos_"
```
**Résultat attendu :** Deux conteneurs `phaos_postgres` (image `postgis/postgis:18-3.7`) et `phaos_redis` (image `redis:8.10.3`) au statut `Up`.

---

## 3. Vérification de PostgreSQL, PostGIS et Redis

### Test PostGIS dans PostgreSQL
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "SELECT PostGIS_Version();"
```
**Résultat attendu :**
```text
3.7 USE_GEOS=1 USE_PROJ=1 USE_STATS=1
```

### Test de connectivité Redis
```powershell
docker exec phaos_redis redis-cli ping
```
**Résultat attendu :**
```text
PONG
```

---

## 4. Installation des Dépendances et Démarrage de l'API

### Installation des dépendances
```powershell
pnpm install
```

### Compilation du backend NestJS
```powershell
pnpm --filter api run build
```

### Démarrage du serveur NestJS en mode développement
```powershell
pnpm --filter api run start:dev
```
L'API démarre et écoute sur `http://localhost:3000`.

---

## 5. Exécution des Migrations et Seeders Idempotents

Le seeder configure automatiquement la base de données, exécute les migrations TypeORM, initialise les six rôles métier, les permissions associées, les forfaits et fonctionnalités d'abonnement, l'organisation interne PHAOS et provisionne le Super Admin avec un hachage **Argon2id**.

```powershell
pnpm --filter api run seed:dist
```
*Note : Le seeder est strictement idempotent. Son exécution répétée ne produit aucun doublon ni erreur.*

---

## 6. Procédure de Connexion du Super Admin

### Requête de Login
```powershell
$body = @{
  username = "superadmin"
  password = "PhaosAdmin2026!Secure"
} | ConvertTo-Json

$loginResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/auth/login" `
  -Method Post `
  -Body $body `
  -ContentType "application/json"

$adminToken = $loginResponse.data.accessToken
$refreshToken = $loginResponse.data.refreshToken
Write-Host "Super Admin connecté avec succès ! Jeton JWT obtenu."
```

### Consultation du profil connecté (`/auth/me`)
```powershell
$headers = @{ Authorization = "Bearer $adminToken" }
$me = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/auth/me" -Method Get -Headers $headers
$me.data | ConvertTo-Json -Depth 4
```
**Résultat attendu :** Code HTTP `200`, rôle `SUPER_ADMIN`, organisation `PHAOS TRACE International` et liste complète des 30 permissions.

---

## 7. Exemples de Requêtes HTTP (Auth, Refresh, Logout)

### A. Renouvellement de Jeton (Refresh Token Rotation)
```powershell
$refreshBody = @{ refreshToken = $refreshToken } | ConvertTo-Json
$refreshResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/auth/refresh" `
  -Method Post `
  -Body $refreshBody `
  -ContentType "application/json"

$newAccessToken = $refreshResponse.data.accessToken
$newRefreshToken = $refreshResponse.data.refreshToken
Write-Host "Jeton rafraîchi avec succès !"
```

### B. Déconnexion (Révocation de Session)
```powershell
$logoutBody = @{ refreshToken = $newRefreshToken } | ConvertTo-Json
$headers = @{ Authorization = "Bearer $newAccessToken" }
$logoutResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/auth/logout" `
  -Method Post `
  -Headers $headers `
  -Body $logoutBody `
  -ContentType "application/json"

$logoutResponse | ConvertTo-Json
```
**Résultat attendu :** Code HTTP `200`, `message: "Déconnexion effectuée avec succès."`. La session est immédiatement révoquée dans PostgreSQL et blacklistée dans Redis.

---

## 8. Tests des Six Rôles Métier et de leurs Permissions

### 1. `SUPER_ADMIN`
- **Périmètre :** Contrôle total, création des utilisateurs, des organisations, des rôles et des abonnements.
- **Organisation :** Interne PHAOS (`PHAOS`) ou global.

### 2. `COMPANY_MANAGER`
- **Périmètre :** Gestion de sa propre entreprise (`COMPANY`), scan QR, déclaration des mouvements, visualisation de la cartographie, reporting d'entreprise, export Excel.
- **Règle stricte :** Organisation de type `COMPANY` obligatoire.

### 3. `STOCK_MANAGER`
- **Périmètre :** Gestion des stocks, validation des mouvements, transferts, gestion des produits et scan QR.
- **Règle stricte :** Organisation de type `PHAOS` obligatoire (rôle interne).

### 4. `FIELD_AGENT`
- **Périmètre :** Déclaration de mouvements, téléversement de preuves (photos, GPS), scan QR.
- **Règle stricte :** Attribut `agentType` obligatoire (`INTERNAL`, `RESELLER`, ou `DISTRIBUTOR`).
  - `INTERNAL` $\rightarrow$ Organisation `PHAOS`
  - `RESELLER` $\rightarrow$ Organisation `RESELLER`
  - `DISTRIBUTOR` $\rightarrow$ Organisation `DISTRIBUTOR`

### 5. `MINISTRY`
- **Périmètre :** Cartographie institutionnelle, reporting sectoriel et KPIs autorisés.
- **Règle stricte :** Organisation de type `MINISTRY` obligatoire.

### 6. `DONOR`
- **Périmètre :** Suivi des zones financées, reporting des subventions et métriques d'impact.
- **Règle stricte :** Organisation de type `DONOR` obligatoire.

### Exemple PowerShell de Création d'un Utilisateur `COMPANY_MANAGER`
```powershell
# 1. Création de l'organisation Entreprise
$orgBody = @{
  name = "Solar Madagascar SARL"
  code = "SMS-001"
  type = "COMPANY"
  companyProfile = @{
    taxId = "NIF-123456789"
    industrySector = "Énergie Solaire"
    website = "https://solarmada.mg"
  }
} | ConvertTo-Json

$org = (Invoke-RestMethod -Uri "http://localhost:3000/api/v1/organizations" `
  -Method Post -Headers $headers -Body $orgBody -ContentType "application/json").data

# 2. Création du compte utilisateur
$userBody = @{
  username = "responsable_solar"
  email = "responsable@solarmada.mg"
  password = "ManagerPassword2026!"
  firstName = "Andry"
  lastName = "Rabe"
  roleId = "<ID_ROLE_COMPANY_MANAGER>"
  organizationId = $org.id
} | ConvertTo-Json

$user = (Invoke-RestMethod -Uri "http://localhost:3000/api/v1/users" `
  -Method Post -Headers $headers -Body $userBody -ContentType "application/json").data
```

---

## 9. Tests du Cycle de Vie des Abonnements

### Création d'un abonnement actif
```powershell
$subBody = @{
  organizationId = $org.id
  planId = "<ID_PLAN_BASIC_OU_ENTERPRISE>"
  durationMonths = 12
} | ConvertTo-Json

$sub = (Invoke-RestMethod -Uri "http://localhost:3000/api/v1/subscriptions" `
  -Method Post -Headers $headers -Body $subBody -ContentType "application/json").data
```

### Renouvellement d'un abonnement (+6 mois)
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/subscriptions/$($sub.id)/renew" `
  -Method Post -Headers $headers -Body (@{ durationMonths = 6 } | ConvertTo-Json) -ContentType "application/json"
```

### Suspension d'un abonnement
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/subscriptions/$($sub.id)/status" `
  -Method Patch -Headers $headers -Body (@{ status = "SUSPENDED" } | ConvertTo-Json) -ContentType "application/json"
```

### Réactivation d'un abonnement
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/subscriptions/$($sub.id)/status" `
  -Method Patch -Headers $headers -Body (@{ status = "ACTIVE" } | ConvertTo-Json) -ContentType "application/json"
```

---

## 10. Tests d'Isolation des Données entre Organisations

1. **Isolation en lecture (`GET /api/v1/organizations`) :**
   - Un utilisateur connecté avec le rôle `COMPANY_MANAGER` ne reçoit **que** sa propre organisation.
   - Le `SUPER_ADMIN` reçoit l'ensemble des organisations.

2. **Tentative de consultation illicite (`GET /api/v1/organizations/:id`) :**
   - Si un `COMPANY_MANAGER` tente d'accéder à l'identifiant d'une autre organisation (ex: PHAOS ou un concurrent), le serveur rejette la requête avec un code **HTTP 403 Forbidden**.

3. **Tentative de création non autorisée (`POST /api/v1/users` ou `POST /api/v1/organizations`) :**
   - Seul le `SUPER_ADMIN` possède l'autorisation. Toute tentative par un autre rôle renvoie **HTTP 403 Forbidden**.

---

## 11. Requêtes SQL Directes de Contrôle

Exécutez ces requêtes via PowerShell dans le conteneur PostgreSQL :

### 1. Utilisateurs, rôles et organisations
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
SELECT u.username, u.email, r.name as role, o.name as organization, u.\"isActive\", u.\"agentType\"
FROM users u
LEFT JOIN roles r ON u.\"roleId\" = r.id
LEFT JOIN organizations o ON u.\"organizationId\" = o.id;
"
```

### 2. Permissions par rôle
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
SELECT r.name as role, COUNT(rp.\"permissionId\") as permissions_count
FROM roles r
LEFT JOIN role_permissions rp ON r.id = rp.\"roleId\"
GROUP BY r.name
ORDER BY permissions_count DESC;
"
```

### 3. Forfaits et fonctionnalités actives
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
SELECT p.code as plan_code, p.name as plan_name, p.price, f.code as feature_code, f.name as feature_name
FROM subscription_plans p
JOIN plan_features pf ON p.id = pf.\"planId\"
JOIN subscription_features f ON pf.\"featureId\" = f.id
WHERE pf.\"isEnabled\" = true
ORDER BY p.price, f.code;
"
```

### 4. Abonnements des organisations
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
SELECT o.name as organization, p.name as plan, s.status, s.\"startDate\", s.\"endDate\"
FROM subscriptions s
JOIN organizations o ON s.\"organizationId\" = o.id
JOIN subscription_plans p ON s.\"planId\" = p.id;
"
```

### 5. Sessions actives et révocation
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
SELECT s.id, u.username, s.\"isRevoked\", s.\"expiresAt\", s.\"createdAt\"
FROM user_sessions s
JOIN users u ON s.\"userId\" = u.id
ORDER BY s.\"createdAt\" DESC;
"
```

### 6. Journal d'Audit des opérations sensibles
```powershell
docker exec phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
SELECT a.action, a.entity, a.\"entityId\", u.username, a.\"createdAt\"
FROM audit_logs a
LEFT JOIN users u ON a.\"userId\" = u.id
ORDER BY a.\"createdAt\" DESC
LIMIT 15;
"
```

---

## 12. Tableau Récapitulatif des Codes d'Erreur HTTP

| Code HTTP | Description | Scénario de Déclenchement |
|---|---|---|
| **200 OK** | Succès | Connexion réussie, refresh réussi, consultation profil (`/auth/me`), mise à jour. |
| **201 Created** | Ressource créée | Création d'un utilisateur, organisation, forfait ou abonnement. |
| **400 Bad Request** | Requête invalide | Incohérence métier (ex: `COMPANY_MANAGER` sans organisation, `FIELD_AGENT` sans `agentType`, mot de passe trop court). |
| **401 Unauthorized** | Non authentifié | Identifiants erronés, jeton JWT expiré ou absent, refresh token révoqué. |
| **403 Forbidden** | Accès interdit | Droits ou permissions insuffisants, tentative d'accès aux données d'une autre entreprise, abonnement expiré/suspendu. |
| **404 Not Found** | Ressource introuvable | Utilisateur, rôle, organisation ou abonnement inexistant pour l'identifiant fourni. |
| **409 Conflict** | Conflit d'unicité | Nom d'utilisateur déjà pris, email déjà utilisé, ou code organisation déjà existant. |
