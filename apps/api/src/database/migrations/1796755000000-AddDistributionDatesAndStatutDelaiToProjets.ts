import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDistributionDatesAndStatutDelaiToProjets1796755000000 implements MigrationInterface {
    name = 'AddDistributionDatesAndStatutDelaiToProjets1796755000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."statut_delai_projet_enum" AS ENUM('A_TEMPS', 'APPROCHE_ECHEANCE', 'EN_RETARD'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await queryRunner.query(`ALTER TABLE "projets" ADD COLUMN IF NOT EXISTS "date_debut_distribution" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "projets" ADD COLUMN IF NOT EXISTS "date_fin_distribution" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "projets" ADD COLUMN IF NOT EXISTS "statut_delai" "public"."statut_delai_projet_enum" NOT NULL DEFAULT 'A_TEMPS'`);
        await queryRunner.query(`ALTER TABLE "projets" ADD COLUMN IF NOT EXISTS "hors_fenetre_distribution" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "projets" DROP COLUMN IF EXISTS "hors_fenetre_distribution"`);
        await queryRunner.query(`ALTER TABLE "projets" DROP COLUMN IF EXISTS "statut_delai"`);
        await queryRunner.query(`ALTER TABLE "projets" DROP COLUMN IF EXISTS "date_fin_distribution"`);
        await queryRunner.query(`ALTER TABLE "projets" DROP COLUMN IF EXISTS "date_debut_distribution"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_delai_projet_enum"`);
    }
}
