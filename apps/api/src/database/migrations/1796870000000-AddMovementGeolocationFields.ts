import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMovementGeolocationFields1796870000000 implements MigrationInterface {
  name = 'AddMovementGeolocationFields1796870000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ventes" ADD COLUMN IF NOT EXISTS "region" varchar(150)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ventes_region" ON "ventes" ("region")`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "latitude" double precision`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "longitude" double precision`,
    );
    await queryRunner.query(
      `ALTER TABLE "retours" ADD COLUMN IF NOT EXISTS "region" varchar(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "rebuts" ADD COLUMN IF NOT EXISTS "region" varchar(150)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "rebuts" DROP COLUMN IF EXISTS "region"`,
    );
    await queryRunner.query(
      `ALTER TABLE "retours" DROP COLUMN IF EXISTS "region"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "longitude"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "latitude"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_ventes_region"`);
    await queryRunner.query(
      `ALTER TABLE "ventes" DROP COLUMN IF EXISTS "region"`,
    );
  }
}
