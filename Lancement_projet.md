pnpm --recursive --if-present run dev

Test tâche 1.1 :
docker ps

Set up browse so you can use my Chrome: run irm https://opencode.ai/browse/install.ps1 | iex

docker exec -it phaos_postgres psql -U phaos_admin -d phaos_trace_db

pnpm --filter mobile start

pnpm --filter api run typeorm migration:generate src/database/migrations/CreateTransfertAndTransitColumns -d src/database/data-source.ts
pnpm --filter api run typeorm migration:show -d src/database/data-source.ts
pnpm --filter api run typeorm migration:run -d src/database/data-source.ts

pnpm --filter api exec tsc --noEmit
pnpm --filter web exec tsc --noEmit
pnpm --filter mobile exec tsc --noEmit

1. Vérifier la table, les colonnes, les types, nullable et est_actif = true
# 1. Lister les tables pour vérifier la présence de "users" ou "utilisateurs"
                     List of tables
  Schema  |         Name          | Type  |    Owner
----------+-----------------------+-------+-------------
 public   | audit_logs            | table | phaos_admin
 public   | company_profiles      | table | phaos_admin
 public   | donor_profiles        | table | phaos_admin
 public   | migrations            | table | phaos_admin
 public   | ministry_profiles     | table | phaos_admin
 public   | organizations         | table | phaos_admin
 public   | permissions           | table | phaos_admin
 public   | plan_features         | table | phaos_admin
 public   | role_permissions      | table | phaos_admin
 public   | roles                 | table | phaos_admin
 public   | spatial_ref_sys       | table | phaos_admin
 public   | subscription_features | table | phaos_admin
 public   | subscription_plans    | table | phaos_admin
 public   | subscriptions         | table | phaos_admin
:

# 2. Afficher la structure détaillée (colonnes, types, nullable, valeurs par défaut)
                                                            Table "public.users"
     Column     |           Type           | Collation | Nullable |      Default       | Storage  | Compression | Stats target | Description
----------------+--------------------------+-----------+----------+--------------------+----------+-------------+--------------+-------------
 id             | uuid                     |           | not null | uuid_generate_v4() | plain    |             |              |
 username       | character varying(50)    |           | not null |                    | extended |             |              |
 email          | character varying(255)   |           | not null |                    | extended |             |              |
 passwordHash   | character varying(255)   |           | not null |                    | extended |             |              |
 firstName      | character varying(100)   |           | not null |                    | extended |             |              |
 lastName       | character varying(100)   |           | not null |                    | extended |             |              |
 phoneNumber    | character varying(50)    |           |          |                    | extended |             |              |
 isActive       | boolean                  |           | not null | true               | plain    |             |              |
 isSuspended    | boolean                  |           | not null | false              | plain    |             |              |
 agentType      | users_agenttype_enum     |           |          |                    | plain    |             |              |
 roleId         | uuid                     |           | not null |                    | plain    |             |              |
 organizationId | uuid                     |           |          |                    | plain    |             |              |
 lastLoginAt    | timestamp with time zone |           |          |                    | plain    |             |              |
 createdAt      | timestamp with time zone |           | not null | now()              | plain    |             |              |
 updatedAt      | timestamp with time zone |           | not null | now()              | plain    |             |              |
 deletedAt      | timestamp with time zone |           |          |                    | plain    |             |              |
Indexes:
    "users_pkey" PRIMARY KEY, btree (id)
    "IDX_users_org" btree ("organizationId")
:

2. Vérifier les index et l'unicité (email, nom_utilisateur, dolibarr_tiers_id)
PS E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace> docker exec -it phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "
>> SELECT tablename, indexname, indexdef
>> FROM pg_indexes
>> WHERE tablename IN ('users', 'utilisateurs');"
 tablename |     indexname      |                                   indexdef
-----------+--------------------+-------------------------------------------------------------------------------
 users     | users_pkey         | CREATE UNIQUE INDEX users_pkey ON public.users USING btree (id)
 users     | users_username_key | CREATE UNIQUE INDEX users_username_key ON public.users USING btree (username)
 users     | users_email_key    | CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)
 users     | IDX_users_role     | CREATE INDEX "IDX_users_role" ON public.users USING btree ("roleId")
 users     | IDX_users_org      | CREATE INDEX "IDX_users_org" ON public.users USING btree ("organizationId")
(5 rows)

3. Vérifier l'énumération des rôles système (SUPERADMIN, RESPONSABLE_ENTREPRISE, RESPONSABLE_STOCK, AGENT_TERRAIN)
# Cas A : Vérifier les types ENUM PostgreSQL
         enum_name         |   enum_value
---------------------------+-----------------
 roles_name_enum           | DONOR
 roles_name_enum           | MINISTRY
 roles_name_enum           | FIELD_AGENT
 roles_name_enum           | STOCK_MANAGER
 roles_name_enum           | COMPANY_MANAGER
 roles_name_enum           | SUPER_ADMIN
 organizations_type_enum   | DISTRIBUTOR
 organizations_type_enum   | RESELLER
 organizations_type_enum   | DONOR
 organizations_type_enum   | MINISTRY
 organizations_type_enum   | COMPANY
 organizations_type_enum   | PHAOS
 users_agenttype_enum      | DISTRIBUTOR
 users_agenttype_enum      | RESELLER
 users_agenttype_enum      | INTERNAL
:

# Cas B : Vérifier les enregistrements dans la table roles
                  id                  |      name       |          label           |                                                            description                                                            | isSystem |           createdAt           |           updatedAt
--------------------------------------+-----------------+--------------------------+-----------------------------------------------------------------------------------------------------------------------------------+----------+-------------------------------+-------------------------------
 5f5c8fc3-ae22-4911-beb4-9c02d55420bd | SUPER_ADMIN     | Super Administrateur     | Administration complète, création des comptes, gestion des organisations, rôles, permissions et abonnements, import/export Excel. | t        | 2026-11-23 10:56:39.752489+00 | 2026-11-23 10:56:39.752489+00
 ef40c4fe-5f1a-4a05-bf8a-bfb5f8114fc6 | COMPANY_MANAGER | Responsable d'Entreprise | Consultation des produits, scan QR, historique, cartographie et reporting de son entreprise.                                      | t        | 2026-11-23 10:56:39.804781+00 | 2026-11-23 10:56:39.804781+00
 a32d44a4-1d30-45a5-8925-93942f1a5ee9 | STOCK_MANAGER   | Gestionnaire de Stock    | Gestion et validation des entrées, sorties, transferts et ajustements de stock. Interne PHAOS.                                    | t        | 2026-11-23 10:56:39.827792+00 | 2026-11-23 10:56:39.827792+00
 14eca470-85b6-4a7d-a83c-68a54669b9ea | FIELD_AGENT     | Agent Terrain            | Déclaration des mouvements, scan QR, formulaires et ajout de preuves (photos, GPS, documents).                                    | t        | 2026-11-23 10:56:39.854623+00 | 2026-11-23 10:56:39.854623+00
 27211fab-5e29-4f46-b02b-0cae4262e962 | MINISTRY        | Ministère / Régulateur   | Cartographie institutionnelle, reporting et KPIs autorisés.                                                                       | t        | 2026-11-23 10:56:39.869015+00 | 2026-11-23 10:56:39.869015+00
 0f9bf683-d412-4f91-8cf5-1c3c9a3bac81 | DONOR           | Bailleur de Fonds        | Suivi des zones financées, subventions, impacts et durabilité.                                                                    | t        | 2026-11-23 10:56:39.910047+00 | 2026-11-23 10:56:39.910047+00
(6 rows)
:

4. Vérifier les migrations appliquées
PS E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace> # En base de données (historique des migrations exécutées)
>> docker exec -it phaos_postgres psql -U phaos_admin -d phaos_trace_db -c "SELECT * FROM migrations;"
 id |   timestamp   |                  name
----+---------------+----------------------------------------
  1 | 1740000000000 | InitialAuthAndRolesSchema1740000000000
(1 row)

# Chercher où est instanciée une DataSource ou où se trouvent les migrations
PS E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace> Select-String -Path (Get-ChildItem -Recurse -Path apps/api -Include *.ts -Exclude *.d.ts) -Pattern "new DataSource|migrations"

apps\api\src\database\data-source.ts:18:  migrations: [path.join(__dirname, 'migrations', '*{.ts,.js}')],
apps\api\src\database\data-source.ts:23:const AppDataSource = new DataSource(dataSourceOptions);
apps\api\src\seeders\run-seed.ts:9:    console.log('Exécution des migrations TypeORM en attente...');
apps\api\src\seeders\run-seed.ts:10:    await AppDataSource.runMigrations();

# Lister les fichiers contenant "migration" ou "data-source" dans apps/api
PS E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace> Get-ChildItem -Recurse -Path apps/api -Include *migration*,*data-source*,*typeorm* | Select-Object FullName

FullName
--------
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\dist\database\migrations
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\dist\database\data-source.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\dist\database\data-source.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\dist\database\data-source.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm-ts-node-commonjs
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm-ts-node-commonjs.CMD
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm-ts-node-commonjs.ps1
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm-ts-node-esm
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm-ts-node-esm.CMD
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm-ts-node-esm.ps1
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm.CMD
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\.bin\typeorm.ps1
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\common\typeorm-compat.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\common\typeorm-compat.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\common\typeorm.decorators.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\common\typeorm.decorators.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\common\typeorm.utils.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\common\typeorm.utils.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\exceptions\duplicate-data-source.exceptio...
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\exceptions\duplicate-data-source.exceptio...
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\interfaces\data-source-ref.type.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\interfaces\data-source-ref.type.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\interfaces\typeorm-options.interface.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\interfaces\typeorm-options.interface.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\data-source-name.registry.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\data-source-name.registry.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm-core.module.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm-core.module.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm.constants.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm.constants.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm.module.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm.module.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm.providers.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\dist\typeorm.providers.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm-ts-node-commonjs
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm-ts-node-commonjs.CMD
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm-ts-node-commonjs.ps1
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm-ts-node-esm
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm-ts-node-esm.CMD
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm-ts-node-esm.ps1
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm.CMD
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\@nestjs\typeorm\node_modules\.bin\typeorm.ps1
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\axios\MIGRATION_GUIDE.md
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\data-source
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\error\TypeORMError.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\error\TypeORMError.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\error\TypeORMError.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\Migration.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\Migration.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\Migration.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\MigrationExecutor.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\MigrationExecutor.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\MigrationExecutor.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\MigrationInterface.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\MigrationInterface.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\browser\migration\MigrationInterface.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationCreateCommand.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationCreateCommand.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationCreateCommand.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationGenerateCommand.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationGenerateCommand.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationGenerateCommand.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationRevertCommand.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationRevertCommand.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationRevertCommand.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationRunCommand.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationRunCommand.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationRunCommand.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationShowCommand.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationShowCommand.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\commands\MigrationShowCommand.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\data-source
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\error\TypeORMError.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\error\TypeORMError.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\error\TypeORMError.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\Migration.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\Migration.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\Migration.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\MigrationExecutor.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\MigrationExecutor.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\MigrationExecutor.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\MigrationInterface.d.ts
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\MigrationInterface.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\migration\MigrationInterface.js.map
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\typeorm-class-transformer-shim.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\node_modules\typeorm\typeorm-model-shim.js
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\database\migrations
E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api\src\database\data-source.ts

PS E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace> pnpm --filter api typeorm migration:show -d src/database/data-source.ts

> api@0.0.1 typeorm E:\PHAOS\SOUTENANCE\developpement_phaos_trace\phaos_trace\apps\api
> typeorm-ts-node-commonjs "migration:show" "-d" "src/database/data-source.ts"

◇ injected env (21) from .env
◇ injected env (0) from apps\api\.env
[X] 1 InitialAuthAndRolesSchema1740000000000