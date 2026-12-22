import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Corrige la désynchronisation entre l'entité `Produit` et le schéma PostgreSQL.
 *
 * L'entité `Produit` expose `id_produit` (identifiant métier du produit) mais la
 * colonne n'existait pas sur la table `produits`. TypeORM générait alors des
 * requêtes référençant `"produit"."id_produit"`, provoquant une erreur
 * `QueryFailedError` PostgreSQL `42703` (`column produit.id_produit does not exist`)
 * notamment lors de `QrService.listerPourActivation`.
 *
 * Cette migration ajoute `id_produit` (nullable, indexée, idempotente) sur
 * `produits`. Elle est sûre à ré-exécuter.
 */
export class AddIdProduitToProduits1795800000001 implements MigrationInterface {
  name = 'AddIdProduitToProduits1795800000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "id_produit" varchar(100) NULL;`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_produits_id_produit" ON "produits" ("id_produit");`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_produits_id_produit";`);
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN IF EXISTS "id_produit";`,
    );
  }
}
