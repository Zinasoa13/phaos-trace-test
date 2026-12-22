import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSuiviUsageSavTable1796759000000 implements MigrationInterface {
    name = 'CreateSuiviUsageSavTable1796759000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."categorie_suivi_usage_enum" AS ENUM('utilisation', 'incident'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."detail_utilisation_sav_enum" AS ENUM('mauvaises_pratiques', 'jamais_utilise', 'utilise_regulierement_partiellement'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."detail_incident_sav_enum" AS ENUM('casse', 'defaut_fabrication', 'inadaptation_marmites_locales', 'poignee_desserree', 'allumage_difficile'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "suivi_usage_sav" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "produit_id" uuid NOT NULL,
                "agent_id" uuid NOT NULL,
                "id_menage" character varying(120) NOT NULL,
                "nom_menage" character varying(255) NOT NULL,
                "sensibilisation_realisee" boolean NOT NULL DEFAULT false,
                "categorie_suivi" "public"."categorie_suivi_usage_enum" NOT NULL,
                "detail_utilisation" "public"."detail_utilisation_sav_enum",
                "detail_incident" "public"."detail_incident_sav_enum",
                "satisfaction_etoiles" integer NOT NULL,
                "latitude" double precision NOT NULL,
                "longitude" double precision NOT NULL,
                "date_suivi" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_suivi_usage_sav_id" PRIMARY KEY ("id"),
                CONSTRAINT "CHK_suivi_usage_sav_etoiles" CHECK ("satisfaction_etoiles" >= 1 AND "satisfaction_etoiles" <= 5),
                CONSTRAINT "FK_suivi_usage_sav_produit" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_suivi_usage_sav_agent" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_suivi_usage_sav_produit_id" ON "suivi_usage_sav" ("produit_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_suivi_usage_sav_agent_id" ON "suivi_usage_sav" ("agent_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_suivi_usage_sav_id_menage" ON "suivi_usage_sav" ("id_menage")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_suivi_usage_sav_date_suivi" ON "suivi_usage_sav" ("date_suivi")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_suivi_usage_sav_date_suivi"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_suivi_usage_sav_id_menage"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_suivi_usage_sav_agent_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_suivi_usage_sav_produit_id"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "suivi_usage_sav"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."detail_incident_sav_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."detail_utilisation_sav_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."categorie_suivi_usage_enum"`);
    }
}
