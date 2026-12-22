import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductSaleStatuses1796900000000 implements MigrationInterface {
  name = 'AddProductSaleStatuses1796900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "statut_vente_produit_enum" AS ENUM (
        'vente finale',
        'vente à revendeur',
        'vente finale par revendeur'
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "produits"
      ADD COLUMN "statut_vente" "statut_vente_produit_enum"
    `);
    await queryRunner.query(`
      UPDATE "produits" AS produit
      SET "statut_vente" = CASE derniere_vente."type_vente"
        WHEN 'VENTE_MENAGE_AGENT' THEN 'vente finale'::"statut_vente_produit_enum"
        WHEN 'VENTE_REVENDEUR' THEN 'vente à revendeur'::"statut_vente_produit_enum"
        WHEN 'VENTE_MENAGE_REVENDEUR' THEN 'vente finale par revendeur'::"statut_vente_produit_enum"
      END
      FROM (
        SELECT DISTINCT ON (vente_produit."produit_id")
          vente_produit."produit_id",
          vente."type_vente"
        FROM "vente_produits" AS vente_produit
        INNER JOIN "ventes" AS vente
          ON vente."id" = vente_produit."vente_id"
        ORDER BY
          vente_produit."produit_id",
          vente."date_creation" DESC,
          vente."date_vente" DESC,
          vente_produit."date_creation" DESC
      ) AS derniere_vente
      WHERE produit."id" = derniere_vente."produit_id"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "produits"
      DROP COLUMN "statut_vente"
    `);
    await queryRunner.query(`DROP TYPE "statut_vente_produit_enum"`);
  }
}
