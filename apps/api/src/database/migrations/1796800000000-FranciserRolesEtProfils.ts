import { MigrationInterface, QueryRunner } from 'typeorm';

export class FranciserRolesEtProfils1796800000000 implements MigrationInterface {
  name = 'FranciserRolesEtProfils1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'SUPER_ADMIN' TO 'SUPERADMIN'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'COMPANY_MANAGER' TO 'RESPONSABLE_ENTREPRISE'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'STOCK_MANAGER' TO 'RESPONSABLE_STOCK'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'FIELD_AGENT' TO 'AGENT_TERRAIN'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'MINISTRY' TO 'MINISTERE'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'DONOR' TO 'BAILLEUR'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" ADD VALUE IF NOT EXISTS 'REVENDEUR'`);

    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'COMPANY' TO 'ENTREPRISE'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'MINISTRY' TO 'MINISTERE'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'DONOR' TO 'BAILLEUR'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'RESELLER' TO 'REVENDEUR'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'DISTRIBUTOR' TO 'DISTRIBUTEUR'`);

    await queryRunner.query(`ALTER TYPE "users_agenttype_enum" RENAME VALUE 'INTERNAL' TO 'INTERNE'`);
    await queryRunner.query(`ALTER TYPE "users_agenttype_enum" RENAME VALUE 'RESELLER' TO 'REVENDEUR'`);
    await queryRunner.query(`ALTER TYPE "users_agenttype_enum" RENAME VALUE 'DISTRIBUTOR' TO 'DISTRIBUTEUR'`);

    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'ACTIVE' TO 'ACTIF'`);
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'EXPIRED' TO 'EXPIREE'`);
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'SUSPENDED' TO 'SUSPENDU'`);
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'CANCELLED' TO 'ANNULEE'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'ACTIF' TO 'ACTIVE'`);
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'EXPIREE' TO 'EXPIRED'`);
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'SUSPENDU' TO 'SUSPENDED'`);
    await queryRunner.query(`ALTER TYPE "subscriptions_status_enum" RENAME VALUE 'ANNULEE' TO 'CANCELLED'`);

    await queryRunner.query(`ALTER TYPE "users_agenttype_enum" RENAME VALUE 'INTERNE' TO 'INTERNAL'`);
    await queryRunner.query(`ALTER TYPE "users_agenttype_enum" RENAME VALUE 'REVENDEUR' TO 'RESELLER'`);
    await queryRunner.query(`ALTER TYPE "users_agenttype_enum" RENAME VALUE 'DISTRIBUTEUR' TO 'DISTRIBUTOR'`);

    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'ENTREPRISE' TO 'COMPANY'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'MINISTERE' TO 'MINISTRY'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'BAILLEUR' TO 'DONOR'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'REVENDEUR' TO 'RESELLER'`);
    await queryRunner.query(`ALTER TYPE "organizations_type_enum" RENAME VALUE 'DISTRIBUTEUR' TO 'DISTRIBUTOR'`);

    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'SUPERADMIN' TO 'SUPER_ADMIN'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'RESPONSABLE_ENTREPRISE' TO 'COMPANY_MANAGER'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'RESPONSABLE_STOCK' TO 'STOCK_MANAGER'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'AGENT_TERRAIN' TO 'FIELD_AGENT'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'MINISTERE' TO 'MINISTRY'`);
    await queryRunner.query(`ALTER TYPE "roles_name_enum" RENAME VALUE 'BAILLEUR' TO 'DONOR'`);
  }
}
