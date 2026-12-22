import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 3.2 — Création de la table `codes_qr` et liaison 1-to-1 vers `produits`.
 *
 * Crée les éléments suivants :
 *  - Type ENUM `statut_code_qr_enum` : ('non-attribue', 'active', 'bloque', 'distribue')
 *  - Table `codes_qr` : id (UUID), code (unique), url_image, statut (défaut 'non-attribue'),
 *    date_generation, date_activation, produit_id (liaison stricte 1-to-1 vers produits)
 *  - Index unique sur `code` et index unique sur `produit_id` (garantit la liaison 1-to-1)
 *  - Clé étrangère `FK_codes_qr_produits` -> `produits(id)` ON DELETE CASCADE
 */
export class CreateCodesQrTable1795682983154 implements MigrationInterface {
  name = 'CreateCodesQrTable1795682983154';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Type ENUM `statut_code_qr_enum`
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_code_qr_enum" AS ENUM ('non-attribue', 'active', 'bloque', 'distribue');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 2. Table `codes_qr`
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "codes_qr" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "code" VARCHAR(100) NOT NULL,
        "url_image" VARCHAR(500) NOT NULL,
        "statut" "statut_code_qr_enum" NOT NULL DEFAULT 'non-attribue',
        "date_generation" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "date_activation" TIMESTAMPTZ NULL,
        "produit_id" UUID NOT NULL,
        CONSTRAINT "PK_codes_qr_id" PRIMARY KEY ("id")
      );
    `);

    // 3. Index uniques : code QR métier + liaison stricte un-à-un vers Produit
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_codes_qr_code"
      ON "codes_qr"("code");
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_codes_qr_produit_id"
      ON "codes_qr"("produit_id");
    `);

    // 4. Clé étrangère 1-to-1 vers `produits` (suppression en cascade du QR code)
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "codes_qr"
        ADD CONSTRAINT "FK_codes_qr_produits"
        FOREIGN KEY ("produit_id") REFERENCES "produits"("id")
        ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "codes_qr" DROP CONSTRAINT IF EXISTS "FK_codes_qr_produits";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "codes_qr";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_code_qr_enum";`);
  }
}
