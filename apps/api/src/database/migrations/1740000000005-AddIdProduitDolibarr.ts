import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 3.3 — Ajout de la colonne `id_produit_dolibarr` sur la table `produits`.
 *
 * Cette colonne stocke l'identifiant retourné par l'API Dolibarr lors de la
 * synchronisation d'une fiche produit. Elle est nullable (null = non synchronisé).
 */
export class AddIdProduitDolibarr1740000000005 implements MigrationInterface {
  name = 'AddIdProduitDolibarr1740000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "produits"
      ADD COLUMN IF NOT EXISTS "id_produit_dolibarr" VARCHAR(100) NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_produits_id_produit_dolibarr"
      ON "produits"("id_produit_dolibarr");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_produits_id_produit_dolibarr";`);
    await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN IF EXISTS "id_produit_dolibarr";`);
  }
}
