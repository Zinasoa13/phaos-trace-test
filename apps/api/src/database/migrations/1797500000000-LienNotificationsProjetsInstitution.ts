import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Les notifications de projet (création, distribution réalisée, échéance
 * proche) reçues par les comptes Ministère pointaient vers le tableau de
 * bord `/institution`. Elles ouvrent désormais la section Projets.
 */
export class LienNotificationsProjetsInstitution1797500000000 implements MigrationInterface {
  name = 'LienNotificationsProjetsInstitution1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE notifications
         SET lien = '/institution/projets'
       WHERE lien = '/institution'
         AND (type IN ('PROJET_CREE', 'DISTRIBUTION_ENREGISTREE', 'DISTRIBUTION_HORS_FENETRE')
              OR type LIKE '%PROJET%')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE notifications
         SET lien = '/institution'
       WHERE lien = '/institution/projets'
         AND (type IN ('PROJET_CREE', 'DISTRIBUTION_ENREGISTREE', 'DISTRIBUTION_HORS_FENETRE')
              OR type LIKE '%PROJET%')
    `);
  }
}
