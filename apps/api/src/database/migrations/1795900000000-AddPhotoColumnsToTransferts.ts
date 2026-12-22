import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : ajout des colonnes photos_chargement (JSONB) et
 * photo_bon_enlevement (VARCHAR) sur la table `transferts`.
 * Tâche 8.2 — Déclaration mobile de départ de transfert avec photos.
 */
export class AddPhotoColumnsToTransferts1795900000000
  implements MigrationInterface
{
  name = 'AddPhotoColumnsToTransferts1795900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Colonne JSONB pour le tableau d'URLs des photos du chargement
    await queryRunner.query(`
      ALTER TABLE "transferts"
      ADD COLUMN IF NOT EXISTS "photos_chargement" jsonb NOT NULL DEFAULT '[]'
    `);

    // Colonne VARCHAR pour l'URL de la photo du bon d'enlèvement
    await queryRunner.query(`
      ALTER TABLE "transferts"
      ADD COLUMN IF NOT EXISTS "photo_bon_enlevement" character varying
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transferts" DROP COLUMN IF EXISTS "photo_bon_enlevement"`,
    );
    await queryRunner.query(
      `ALTER TABLE "transferts" DROP COLUMN IF EXISTS "photos_chargement"`,
    );
  }
}
