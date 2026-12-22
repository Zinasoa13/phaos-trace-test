import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProjetRegionsTable1796760000000 implements MigrationInterface {
    name = 'CreateProjetRegionsTable1796760000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "projet_regions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "projet_id" uuid NOT NULL,
                "region" character varying(120) NOT NULL,
                "quota_foyers" integer NOT NULL,
                "foyers_distribues" integer NOT NULL DEFAULT 0,
                "quota_atteint" boolean NOT NULL DEFAULT false,
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_projet_regions_id" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_projet_regions_projet_region" UNIQUE ("projet_id", "region"),
                CONSTRAINT "CHK_projet_regions_quota_foyers" CHECK ("quota_foyers" > 0),
                CONSTRAINT "CHK_projet_regions_foyers_distribues" CHECK ("foyers_distribues" >= 0),
                CONSTRAINT "FK_projet_regions_projet" FOREIGN KEY ("projet_id") REFERENCES "projets"("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_projet_regions_projet_id" ON "projet_regions" ("projet_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_projet_regions_region" ON "projet_regions" ("region")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_projet_regions_region"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_projet_regions_projet_id"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "projet_regions"`);
    }
}
