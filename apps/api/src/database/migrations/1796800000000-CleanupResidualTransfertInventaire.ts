import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tâche 9.1 — Nettoyage des résidus des modules obsolètes
 * Commande / Expédition / Livraison / Transfert / Contrôle d'inventaire.
 *
 * La migration précédente (1796754000000) a supprimé les tables métier
 * obsolètes. Celle-ci supprime les colonnes, index et types énumérés qui
 * étaient restés accrochés aux entités conservées.
 */
export class CleanupResidualTransfertInventaire1796800000000
  implements MigrationInterface
{
  name = 'CleanupResidualTransfertInventaire1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Index résiduels (supprimés aussi automatiquement avec les colonnes).
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_1a4e00f21ab40a001890f73567"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_f44fb7f65801caad360a69f250"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_087d4d83e93143e960b4f7a354"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_029058a7522c6874e099736e57"`,
    );

    // Colonnes de litige de transfert sur les produits.
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN IF EXISTS "en_litige_transfert"`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN IF EXISTS "motif_litige_transfert"`,
    );

    // Colonnes de rattachement transfert / contrôle d'inventaire sur les alertes.
    await queryRunner.query(
      `ALTER TABLE "alertes" DROP COLUMN IF EXISTS "transfert_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" DROP COLUMN IF EXISTS "controle_inventaire_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" DROP COLUMN IF EXISTS "ecart_quantite"`,
    );

    // Colonne de rattachement au contrôle d'inventaire sur les pièces de preuve.
    await queryRunner.query(
      `ALTER TABLE "pieces_preuve" DROP COLUMN IF EXISTS "controle_inventaire_id"`,
    );

    // Enumération devenue inutilisée avec la suppression des transferts.
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."statut_transfert_enum"`,
    );

    // L'enumération des pièces de preuve ne doit plus exposer les valeurs
    // 'inventaire' et 'transfert'. On recrée le type avec les valeurs actives.
    await queryRunner.query(
      `ALTER TABLE "pieces_preuve" ALTER COLUMN "type_source" TYPE text USING "type_source"::text`,
    );
    // Les pièces de preuve rattachées à des modules supprimés sont orphelines.
    await queryRunner.query(
      `DELETE FROM "pieces_preuve" WHERE "type_source" IN ('inventaire', 'transfert')`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."type_source_piece_preuve_enum"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."type_source_piece_preuve_enum" AS ENUM('distribution', 'vente', 'retour', 'rebut')`,
    );
    await queryRunner.query(
      `ALTER TABLE "pieces_preuve" ALTER COLUMN "type_source" TYPE "public"."type_source_piece_preuve_enum" USING "type_source"::"public"."type_source_piece_preuve_enum"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restauration structurelle des colonnes et types supprimés.
    await queryRunner.query(
      `ALTER TYPE "public"."type_source_piece_preuve_enum" ADD VALUE IF NOT EXISTS 'inventaire'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."type_source_piece_preuve_enum" ADD VALUE IF NOT EXISTS 'transfert'`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."statut_transfert_enum" AS ENUM('initie', 'en_transit', 'reception_brouillon', 'valide', 'bloque', 'anomalie')`,
    );

    await queryRunner.query(
      `ALTER TABLE "produits" ADD "en_litige_transfert" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ADD "motif_litige_transfert" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" ADD "transfert_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" ADD "controle_inventaire_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" ADD "ecart_quantite" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "pieces_preuve" ADD "controle_inventaire_id" uuid`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_1a4e00f21ab40a001890f73567" ON "produits" ("en_litige_transfert")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f44fb7f65801caad360a69f250" ON "alertes" ("transfert_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_087d4d83e93143e960b4f7a354" ON "alertes" ("controle_inventaire_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_029058a7522c6874e099736e57" ON "pieces_preuve" ("controle_inventaire_id")`,
    );
  }
}
