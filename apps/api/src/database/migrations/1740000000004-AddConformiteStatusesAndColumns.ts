import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration 2.5 — Ajout des statuts de conformité détaillés et colonnes d'évaluation du risque.
 *
 * 1. Étend l'enum PostgreSQL `statut_conformite_enum` avec :
 *    - 'non_conforme_mineur'
 *    - 'non_conforme_majeur'
 * 2. Ajoute les colonnes d'évaluation sur la table `produits` :
 *    - `score_risque` (DOUBLE PRECISION, NULL)
 *    - `motifs_non_conformite` (TEXT[], NULL)
 */
export class AddConformiteStatusesAndColumns1740000000004 implements MigrationInterface {
  name = 'AddConformiteStatusesAndColumns1740000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ajout des nouvelles valeurs d'énumération PostgreSQL
    await queryRunner.query(`
      ALTER TYPE "statut_conformite_enum" ADD VALUE IF NOT EXISTS 'non_conforme_mineur';
    `);
    await queryRunner.query(`
      ALTER TYPE "statut_conformite_enum" ADD VALUE IF NOT EXISTS 'non_conforme_majeur';
    `);

    // 2. Ajout des colonnes score_risque et motifs_non_conformite sur produits
    await queryRunner.query(`
      ALTER TABLE "produits"
        ADD COLUMN IF NOT EXISTS "score_risque" DOUBLE PRECISION NULL,
        ADD COLUMN IF NOT EXISTS "motifs_non_conformite" TEXT[] NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "produits"
        DROP COLUMN IF EXISTS "motifs_non_conformite",
        DROP COLUMN IF EXISTS "score_risque";
    `);
    // Note: PostgreSQL ne permet pas facilement de supprimer des valeurs d'un type ENUM
    // sans recréer le type, ce qui est standard pour les migrations descendantes de type ENUM.
  }
}
