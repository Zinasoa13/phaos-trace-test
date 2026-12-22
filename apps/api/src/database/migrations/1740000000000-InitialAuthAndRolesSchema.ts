import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialAuthAndRolesSchema1740000000000 implements MigrationInterface {
  name = 'InitialAuthAndRolesSchema1740000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Extensions
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "postgis";`);

    // 2. Types ENUM
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "roles_name_enum" AS ENUM(
          'SUPER_ADMIN', 'COMPANY_MANAGER', 'STOCK_MANAGER', 'FIELD_AGENT', 'MINISTRY', 'DONOR'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "organizations_type_enum" AS ENUM(
          'PHAOS', 'COMPANY', 'MINISTRY', 'DONOR', 'RESELLER', 'DISTRIBUTOR'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "users_agenttype_enum" AS ENUM(
          'INTERNAL', 'RESELLER', 'DISTRIBUTOR'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "subscriptions_status_enum" AS ENUM(
          'ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED'
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 3. Table: roles
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "roles" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" "roles_name_enum" NOT NULL UNIQUE,
        "label" varchar(100) NOT NULL,
        "description" text,
        "isSystem" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 4. Table: permissions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "permissions" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" varchar(100) NOT NULL UNIQUE,
        "resource" varchar(50) NOT NULL,
        "action" varchar(50) NOT NULL,
        "description" varchar(255),
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 5. Table: role_permissions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "role_permissions" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "roleId" uuid NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE,
        "permissionId" uuid NOT NULL REFERENCES "permissions"("id") ON DELETE CASCADE,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_role_permission" UNIQUE ("roleId", "permissionId")
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_role_perm_role" ON "role_permissions"("roleId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_role_perm_permission" ON "role_permissions"("permissionId");`);

    // 6. Table: organizations
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "organizations" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" varchar(150) NOT NULL UNIQUE,
        "code" varchar(50) NOT NULL UNIQUE,
        "type" "organizations_type_enum" NOT NULL,
        "email" varchar(255),
        "phone" varchar(50),
        "address" text,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMPTZ
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_org_type" ON "organizations"("type");`);

    // 7. Table: company_profiles
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_profiles" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL UNIQUE REFERENCES "organizations"("id") ON DELETE CASCADE,
        "taxId" varchar(100),
        "registrationNumber" varchar(100),
        "industrySector" varchar(100),
        "website" varchar(255),
        "metadata" jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 8. Table: ministry_profiles
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ministry_profiles" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL UNIQUE REFERENCES "organizations"("id") ON DELETE CASCADE,
        "jurisdiction" varchar(150),
        "department" varchar(150),
        "accreditationCode" varchar(100),
        "metadata" jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 9. Table: donor_profiles
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "donor_profiles" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL UNIQUE REFERENCES "organizations"("id") ON DELETE CASCADE,
        "fundingFocus" varchar(255),
        "countryOfOrigin" varchar(100),
        "totalCommittedFunding" decimal(15, 2),
        "metadata" jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 10. Table: users
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "username" varchar(50) NOT NULL UNIQUE,
        "email" varchar(255) NOT NULL UNIQUE,
        "passwordHash" varchar(255) NOT NULL,
        "firstName" varchar(100) NOT NULL,
        "lastName" varchar(100) NOT NULL,
        "phoneNumber" varchar(50),
        "isActive" boolean NOT NULL DEFAULT true,
        "isSuspended" boolean NOT NULL DEFAULT false,
        "agentType" "users_agenttype_enum",
        "roleId" uuid NOT NULL REFERENCES "roles"("id"),
        "organizationId" uuid REFERENCES "organizations"("id") ON DELETE SET NULL,
        "lastLoginAt" TIMESTAMPTZ,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMPTZ
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_role" ON "users"("roleId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_users_org" ON "users"("organizationId");`);

    // 11. Table: user_sessions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "user_sessions" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "refreshTokenHash" varchar(255) NOT NULL,
        "ipAddress" varchar(45),
        "userAgent" text,
        "isRevoked" boolean NOT NULL DEFAULT false,
        "expiresAt" TIMESTAMPTZ NOT NULL,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sessions_user" ON "user_sessions"("userId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sessions_revoked" ON "user_sessions"("isRevoked");`);

    // 12. Table: audit_logs
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "audit_logs" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "userId" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "action" varchar(100) NOT NULL,
        "entity" varchar(100) NOT NULL,
        "entityId" varchar(255),
        "organizationId" uuid,
        "ipAddress" varchar(45),
        "userAgent" text,
        "details" jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_user" ON "audit_logs"("userId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_action" ON "audit_logs"("action");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_entity" ON "audit_logs"("entity");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_audit_org" ON "audit_logs"("organizationId");`);

    // 13. Table: subscription_plans
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscription_plans" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "code" varchar(50) NOT NULL UNIQUE,
        "name" varchar(100) NOT NULL,
        "description" text,
        "price" decimal(10, 2) NOT NULL DEFAULT 0,
        "currency" varchar(10) NOT NULL DEFAULT 'EUR',
        "durationMonths" integer NOT NULL DEFAULT 12,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 14. Table: subscription_features
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscription_features" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "code" varchar(100) NOT NULL UNIQUE,
        "name" varchar(150) NOT NULL,
        "description" text,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 15. Table: plan_features
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "plan_features" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "planId" uuid NOT NULL REFERENCES "subscription_plans"("id") ON DELETE CASCADE,
        "featureId" uuid NOT NULL REFERENCES "subscription_features"("id") ON DELETE CASCADE,
        "isEnabled" boolean NOT NULL DEFAULT true,
        "limitValue" integer,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_plan_feature" UNIQUE ("planId", "featureId")
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_plan_features_plan" ON "plan_features"("planId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_plan_features_feature" ON "plan_features"("featureId");`);

    // 16. Table: subscriptions
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscriptions" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "organizationId" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
        "planId" uuid NOT NULL REFERENCES "subscription_plans"("id") ON DELETE RESTRICT,
        "status" "subscriptions_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "startDate" TIMESTAMPTZ NOT NULL,
        "endDate" TIMESTAMPTZ NOT NULL,
        "autoRenew" boolean NOT NULL DEFAULT false,
        "metadata" jsonb,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_subscriptions_org" ON "subscriptions"("organizationId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_subscriptions_plan" ON "subscriptions"("planId");`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_subscriptions_status" ON "subscriptions"("status");`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "subscriptions" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "plan_features" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_features" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_plans" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "audit_logs" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_sessions" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "donor_profiles" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ministry_profiles" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "company_profiles" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "organizations" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "role_permissions" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "permissions" CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS "roles" CASCADE;`);

    await queryRunner.query(`DROP TYPE IF EXISTS "subscriptions_status_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "users_agenttype_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "organizations_type_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "roles_name_enum";`);
  }
}
