import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : ajout des colonnes commentaire_resolution, motif_anomalie
 * et valide_par sur la table `transferts`.
 * Tâche 8.4 — Interface Web Superadmin de rapprochement et contrôle.
 */
export class AddResolutionColumnsToTransferts1795910000000
  implements MigrationInterface
{
  name = 'AddResolutionColumnsToTransferts1795910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "transferts"
      ADD COLUMN IF NOT EXISTS "commentaire_resolution" text
    `);

    await queryRunner.query(`
      ALTER TABLE "transferts"
      ADD COLUMN IF NOT EXISTS "motif_anomalie" text
    `);

    await queryRunner.query(`
      ALTER TABLE "transferts"
      ADD COLUMN IF NOT EXISTS "valide_par" character varying(150)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transferts" DROP COLUMN IF EXISTS "valide_par"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transferts" DROP COLUMN IF EXISTS "motif_anomalie"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transferts" DROP COLUMN IF EXISTS "commentaire_resolution"`,
    );
  }
}
