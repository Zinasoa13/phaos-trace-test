import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Colonne « Type de foyer » des ménages importés.
 *
 * Les ménages déjà en base gardent un type de foyer vide et
 * `type_foyer_requis = false` : aucune anomalie n'est levée pour eux. Les
 * prochains imports passent `type_foyer_requis` à vrai, et un type de foyer
 * vide est alors signalé dans les anomalies.
 */
export class AjouterTypeFoyerMenages1797900000000 implements MigrationInterface {
  name = 'AjouterTypeFoyerMenages1797900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "type_foyer" character varying(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "type_foyer_requis" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "type_foyer_requis"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "type_foyer"`,
    );
  }
}
