import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDolibarrSyncToDistributions1796410000000 implements MigrationInterface {
  name = 'AddDolibarrSyncToDistributions1796410000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "distributions" ADD "dolibarr_sync_status" character varying(20) NOT NULL DEFAULT 'en_attente'`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" ADD "dolibarr_sync_error" text`,
    );
    await queryRunner.query(
      `UPDATE "distributions" SET "dolibarr_sync_status" = 'non_applicable'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_distributions_dolibarr_sync_status" ON "distributions" ("dolibarr_sync_status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_distributions_dolibarr_sync_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" DROP COLUMN "dolibarr_sync_error"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" DROP COLUMN "dolibarr_sync_status"`,
    );
  }
}
