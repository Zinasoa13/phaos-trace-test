import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDistributionCaptureMetadata1795771195719 implements MigrationInterface {
  name = 'AddDistributionCaptureMetadata1795771195719';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "distributions"
      ADD COLUMN IF NOT EXISTS "date_capture_appareil" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      UPDATE "distributions"
      SET "date_capture_appareil" = COALESCE("date_distribution", "date_creation", now())
      WHERE "date_capture_appareil" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "distributions"
      ALTER COLUMN "date_capture_appareil" SET NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "distributions"
      ADD COLUMN IF NOT EXISTS "precision_gps" double precision
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "distributions" DROP COLUMN IF EXISTS "precision_gps"`);
    await queryRunner.query(`ALTER TABLE "distributions" DROP COLUMN IF EXISTS "date_capture_appareil"`);
  }
}
