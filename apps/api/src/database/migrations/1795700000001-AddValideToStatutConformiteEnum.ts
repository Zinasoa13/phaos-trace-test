import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 4.4 — Ajout de la valeur 'valide' à l'enum PostgreSQL `statut_conformite_enum`.
 *
 * Permet d'aligner la base de données avec l'entité Produit (StatutConformite.VALIDE)
 * lors de l'activation transactionnelle en masse.
 */
export class AddValideToStatutConformiteEnum1795700000001 implements MigrationInterface {
  name = 'AddValideToStatutConformiteEnum1795700000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "statut_conformite_enum" ADD VALUE IF NOT EXISTS 'valide';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Les valeurs ENUM ne peuvent pas être supprimées sans recréer le type dans PostgreSQL.
  }
}
