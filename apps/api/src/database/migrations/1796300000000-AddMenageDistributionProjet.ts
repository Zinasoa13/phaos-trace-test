import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tâche 2.3 — Chaînage Ménages → Distribution → Projet → Ministère/Bailleur.
 *
 * Ajoute les clés étrangères `distribution_id` et `projet_id` sur la table
 * `beneficiaires` afin que chaque ménage importé soit rattaché à la
 * distribution et au projet ciblés. Les colonnes restent nullables pour ne
 * pas perdre les ménages importés avant cette évolution.
 */
export class AddMenageDistributionProjet1796300000000
  implements MigrationInterface
{
  name = 'AddMenageDistributionProjet1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "distribution_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "projet_id" uuid`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_distribution_id" ON "beneficiaires" ("distribution_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_projet_id" ON "beneficiaires" ("projet_id")`,
    );

    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD CONSTRAINT "FK_beneficiaires_distribution_id" FOREIGN KEY ("distribution_id") REFERENCES "distributions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD CONSTRAINT "FK_beneficiaires_projet_id" FOREIGN KEY ("projet_id") REFERENCES "projets"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP CONSTRAINT "FK_beneficiaires_projet_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP CONSTRAINT "FK_beneficiaires_distribution_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_projet_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_distribution_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "projet_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "distribution_id"`,
    );
  }
}
