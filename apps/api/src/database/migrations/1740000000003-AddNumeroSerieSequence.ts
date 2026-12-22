import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration 2.4 — Séquence PostgreSQL pour les numéros de série PHAOS.
 *
 * Crée une séquence `phaos_numero_serie_seq` utilisée par SerialLotGeneratorService
 * pour allouer des blocs de numéros de série de façon atomique et sans collision,
 * même sous forte concurrence (import simultané de plusieurs fichiers).
 *
 * Format cible du numéro de série : PHS-{ANNEE}-{CODE_ENTREPRISE}-{SEQ_6_CHIFFRES}
 * ex: PHS-2026-FBA-000042
 *
 * La séquence démarre à 1, s'incrémente de 1, sans cycle pour garantir l'unicité absolue.
 */
export class AddNumeroSerieSequence1740000000003 implements MigrationInterface {
  name = 'AddNumeroSerieSequence1740000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Séquence principale pour les numéros de série
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS phaos_numero_serie_seq
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        NO CYCLE
        CACHE 1;
    `);

    // Table de compteurs de lots par (annee, code_entreprise)
    // Permet de générer des codes de lot séquentiels par contexte d'import.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS lot_compteurs (
        annee           SMALLINT     NOT NULL,
        code_entreprise VARCHAR(20)  NOT NULL,
        compteur        INTEGER      NOT NULL DEFAULT 0,
        PRIMARY KEY (annee, code_entreprise)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS lot_compteurs;`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS phaos_numero_serie_seq;`);
  }
}
