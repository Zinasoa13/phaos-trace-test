import { MigrationInterface, QueryRunner } from 'typeorm';

export class CleanupResidualStockTransit1796810000000
  implements MigrationInterface
{
  name = 'CleanupResidualStockTransit1796810000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN IF EXISTS "unites_en_transit"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" DROP COLUMN IF EXISTS "unites_en_transit"`,
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM pg_enum e
          JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = 'statut_stock_enum'
            AND e.enumlabel IN ('reserve', 'en_transit')
        ) THEN
          ALTER TABLE "produits" ALTER COLUMN "statut_stock" DROP DEFAULT;
          ALTER TYPE "public"."statut_stock_enum" RENAME TO "statut_stock_enum_obsolete";
          CREATE TYPE "public"."statut_stock_enum" AS ENUM(
            'en_attente',
            'en_stock',
            'distribue',
            'reforme',
            'bloque',
            'sous_garantie'
          );
          ALTER TABLE "produits"
            ALTER COLUMN "statut_stock" TYPE "public"."statut_stock_enum"
            USING (
              CASE
                WHEN "statut_stock"::text IN ('reserve', 'en_transit') THEN 'en_stock'
                ELSE "statut_stock"::text
              END
            )::"public"."statut_stock_enum";
          DROP TYPE "public"."statut_stock_enum_obsolete";
          ALTER TABLE "produits"
            ALTER COLUMN "statut_stock"
            SET DEFAULT 'en_attente'::"public"."statut_stock_enum";
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM pg_enum e
          JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = 'statut_code_qr_enum'
            AND e.enumlabel = 'reserve'
        ) THEN
          ALTER TABLE "codes_qr" ALTER COLUMN "statut" DROP DEFAULT;
          ALTER TYPE "public"."statut_code_qr_enum" RENAME TO "statut_code_qr_enum_obsolete";
          CREATE TYPE "public"."statut_code_qr_enum" AS ENUM(
            'non-attribue',
            'active',
            'bloque',
            'distribue'
          );
          ALTER TABLE "codes_qr"
            ALTER COLUMN "statut" TYPE "public"."statut_code_qr_enum"
            USING (
              CASE
                WHEN "statut"::text = 'reserve' THEN 'active'
                ELSE "statut"::text
              END
            )::"public"."statut_code_qr_enum";
          DROP TYPE "public"."statut_code_qr_enum_obsolete";
          ALTER TABLE "codes_qr"
            ALTER COLUMN "statut"
            SET DEFAULT 'non-attribue'::"public"."statut_code_qr_enum";
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."statut_stock_enum" ADD VALUE IF NOT EXISTS 'reserve'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."statut_stock_enum" ADD VALUE IF NOT EXISTS 'en_transit'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."statut_code_qr_enum" ADD VALUE IF NOT EXISTS 'reserve'`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "unites_en_transit" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" ADD COLUMN IF NOT EXISTS "unites_en_transit" integer NOT NULL DEFAULT 0`,
    );
  }
}
