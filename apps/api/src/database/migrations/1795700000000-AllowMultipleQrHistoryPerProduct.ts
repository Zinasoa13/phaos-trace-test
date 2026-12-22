import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 4.3 — Support de l'historique des QR codes révoqués/régénérés par produit.
 *
 * 1. Ajoute la colonne `code_qr_id` sur la table `produits`.
 * 2. Rend la colonne `produit_id` de `codes_qr` nullable pour flexibilité.
 * 3. Remplace la contrainte unique stricte sur `produit_id` par un index partiel
 *    unique réservé aux QR codes actifs/non bloqués (`statut != 'bloque'`).
 *    Ceci permet de conserver les anciens QR codes révoqués avec le statut 'bloque'
 *    en historique tout en associant un nouveau QR code sain ('non-attribue') au même produit.
 */
export class AllowMultipleQrHistoryPerProduct1795700000000 implements MigrationInterface {
  name = 'AllowMultipleQrHistoryPerProduct1795700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Colonne `code_qr_id` sur `produits`
    await queryRunner.query(`
      ALTER TABLE "produits"
      ADD COLUMN IF NOT EXISTS "code_qr_id" UUID NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_produits_code_qr_id"
      ON "produits"("code_qr_id");
    `);

    // 2. Rendre `produit_id` nullable sur `codes_qr`
    await queryRunner.query(`
      ALTER TABLE "codes_qr"
      ALTER COLUMN "produit_id" DROP NOT NULL;
    `);

    // 3. Remplacement de la contrainte unique stricte par un index partiel unique
    await queryRunner.query(`
      ALTER TABLE "codes_qr"
      DROP CONSTRAINT IF EXISTS "UQ_26ec8dfe220495fa7b21dccdc1b";
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_codes_qr_produit_id";
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_codes_qr_produit_actif"
      ON "codes_qr"("produit_id")
      WHERE "statut" != 'bloque';
    `);

    // 4. Initialisation de `code_qr_id` sur les produits existants
    await queryRunner.query(`
      UPDATE "produits" p
      SET "code_qr_id" = q."id"
      FROM "codes_qr" q
      WHERE q."produit_id" = p."id"
        AND q."statut" != 'bloque'
        AND p."code_qr_id" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_codes_qr_produit_actif";`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_codes_qr_produit_id" ON "codes_qr"("produit_id");`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_produits_code_qr_id";`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "code_qr_id";`);
  }
}
