import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMenageSerialAndCanal1796840000000 implements MigrationInterface {
  name = 'AddMenageSerialAndCanal1796840000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "numero_serie" varchar(100)`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_beneficiaires_numero_serie" ON "beneficiaires" ("numero_serie") WHERE "numero_serie" IS NOT NULL`);
    await queryRunner.query(`
      WITH base AS (
        SELECT COALESCE(MAX(CAST(SUBSTRING("numero_serie" FROM 'MEN-([0-9]+)') AS INTEGER)), 0) AS maximum
        FROM "beneficiaires"
        WHERE "numero_serie" ~ '^MEN-[0-9]+$'
      ),
      ranked AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY "date_creation", "id") AS rang
        FROM "beneficiaires"
        WHERE "numero_serie" IS NULL
      )
      UPDATE "beneficiaires" b
      SET "numero_serie" = 'MEN-' || LPAD((base.maximum + ranked.rang)::text, 3, '0')
      FROM ranked, base
      WHERE b.id = ranked.id
    `);
    await queryRunner.query(`ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "canal" varchar(30) NOT NULL DEFAULT 'non-définis'`);
    await queryRunner.query(`UPDATE "beneficiaires" SET "canal" = 'vente' WHERE "type_operation" = 'VENTE' OR "statut_vente" = 'VALIDEE'`);
    await queryRunner.query(`UPDATE "beneficiaires" SET "canal" = 'distribution' WHERE "distribution_id" IS NOT NULL OR "type_operation" = 'DISTRIBUTION'`);
    await queryRunner.query(`UPDATE "beneficiaires" SET "canal" = 'non-définis' WHERE "canal" IS NULL OR "canal" NOT IN ('non-définis', 'vente', 'distribution')`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_beneficiaires_canal" ON "beneficiaires" ("canal")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_beneficiaires_canal"`);
    await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "canal"`);
  }
}
