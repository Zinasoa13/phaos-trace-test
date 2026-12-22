import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ajoute les champs techniques et métiers complémentaires aux produits
 * (référencement import, chambre de combustion, épaisseurs, durée de vie, unités).
 */
export class AddProduitTechnicalFields1795800000000 implements MigrationInterface {
  name = 'AddProduitTechnicalFields1795800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "id_produit" varchar(100)`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "entreprise" varchar(100)`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "chambre_combustion" varchar(150)`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "epaisseur_insert" double precision`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "epaisseur_coque" double precision`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "hauteur_pose_marmite" double precision`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "duree_vie" varchar(100)`);
    await queryRunner.query(`ALTER TABLE "produits" ADD COLUMN IF NOT EXISTS "unites" integer NOT NULL DEFAULT 1`);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_produits_id_produit" ON "produits" ("id_produit")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_produits_id_produit"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "unites"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "duree_vie"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "hauteur_pose_marmite"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "epaisseur_coque"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "epaisseur_insert"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "chambre_combustion"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "entreprise"`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "id_produit"`);
  }
}
