import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Création couplée Entreprise + Responsable entreprise et synchronisation Dolibarr.
 *
 * La migration générée automatiquement contenait également des changements
 * étrangers à cette tâche sur la table `entrepots` (suppression de colonnes
 * existantes). Ils ont été volontairement retirés pour éviter toute perte de
 * données : seules les colonnes nécessaires à cette évolution sont appliquées.
 */
export class SyncEnterpriseManagerAndDolibarr1795872591268 implements MigrationInterface {
    name = 'SyncEnterpriseManagerAndDolibarr1795872591268'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "forme_juridique" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "activite" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "responsable_nom" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "contact_responsable" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "dolibarr_tiers_id" character varying(100)`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_organizations_dolibarr_tiers_id" ON "organizations" ("dolibarr_tiers_id")`);
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "address" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_organizations_dolibarr_tiers_id"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "address"`);
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "dolibarr_tiers_id"`);
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "contact_responsable"`);
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "responsable_nom"`);
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "activite"`);
        await queryRunner.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "forme_juridique"`);
    }
}
