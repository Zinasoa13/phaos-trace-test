import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 1. Suivi d'usage SAV : le foyer suivi peut appartenir à un ménage
 *    (bénéficiaire — vente agent ou distribution) OU à un acheteur simple
 *    (vente finale par revendeur). Le rattachement se fait désormais par
 *    identifiant (`menage_id` / `vente_id`) au lieu d'un code texte libre.
 *    Les suivis existants sont rattachés quand leur `id_menage` correspond
 *    à un ménage (id, n° de série ou code ménage).
 * 2. Index utilisés par le journal des mouvements (historique).
 */
export class SuiviUsageBeneficiaireEtIndexHistorique1797400000000
  implements MigrationInterface
{
  name = 'SuiviUsageBeneficiaireEtIndexHistorique1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "suivi_usage_sav"
        ADD COLUMN IF NOT EXISTS "type_beneficiaire" varchar(20) NOT NULL DEFAULT 'MENAGE',
        ADD COLUMN IF NOT EXISTS "menage_id" uuid NULL,
        ADD COLUMN IF NOT EXISTS "vente_id" uuid NULL
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CHK_suivi_usage_sav_type_beneficiaire') THEN
          ALTER TABLE "suivi_usage_sav" ADD CONSTRAINT "CHK_suivi_usage_sav_type_beneficiaire"
            CHECK ("type_beneficiaire" IN ('MENAGE', 'ACHETEUR'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_suivi_usage_sav_menage') THEN
          ALTER TABLE "suivi_usage_sav" ADD CONSTRAINT "FK_suivi_usage_sav_menage"
            FOREIGN KEY ("menage_id") REFERENCES "beneficiaires" ("id") ON DELETE SET NULL;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_suivi_usage_sav_vente') THEN
          ALTER TABLE "suivi_usage_sav" ADD CONSTRAINT "FK_suivi_usage_sav_vente"
            FOREIGN KEY ("vente_id") REFERENCES "ventes" ("id") ON DELETE SET NULL;
        END IF;
      END $$
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_suivi_usage_sav_menage_id" ON "suivi_usage_sav" ("menage_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_suivi_usage_sav_vente_id" ON "suivi_usage_sav" ("vente_id")`,
    );

    // Rattachement des suivis existants à leur ménage quand c'est possible.
    await queryRunner.query(`
      UPDATE "suivi_usage_sav" s
         SET "menage_id" = (
           SELECT bb.id FROM "beneficiaires" bb
            WHERE bb.id::text = s.id_menage
               OR bb.numero_serie = s.id_menage
               OR bb.menage = s.id_menage
            LIMIT 1
         )
       WHERE s."menage_id" IS NULL AND s."vente_id" IS NULL
    `);

    // Index du journal des mouvements.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_distributions_menage_id" ON "distributions" ("menage_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_projets_distribution_id" ON "projets" ("distribution_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_projets_ministere_id" ON "projets" ("ministere_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_projets_bailleur_id" ON "projets" ("bailleur_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_projets_bailleur_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_projets_ministere_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_projets_distribution_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_distributions_menage_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_suivi_usage_sav_vente_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_suivi_usage_sav_menage_id"`);
    await queryRunner.query(`
      ALTER TABLE "suivi_usage_sav"
        DROP CONSTRAINT IF EXISTS "FK_suivi_usage_sav_vente",
        DROP CONSTRAINT IF EXISTS "FK_suivi_usage_sav_menage",
        DROP CONSTRAINT IF EXISTS "CHK_suivi_usage_sav_type_beneficiaire",
        DROP COLUMN IF EXISTS "vente_id",
        DROP COLUMN IF EXISTS "menage_id",
        DROP COLUMN IF EXISTS "type_beneficiaire"
    `);
  }
}
