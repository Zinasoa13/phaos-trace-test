import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateGarantiesTableAndSousGarantieStatus1796758000000 implements MigrationInterface {
    name = 'CreateGarantiesTableAndSousGarantieStatus1796758000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TYPE "public"."statut_stock_enum" ADD VALUE IF NOT EXISTS 'sous_garantie'`);
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."statut_garantie_enum" AS ENUM('active', 'expiree'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "garanties" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "produit_id" uuid NOT NULL,
                "beneficiaire_id" uuid,
                "utilisateur_id" uuid,
                "date_activation" TIMESTAMP WITH TIME ZONE NOT NULL,
                "date_expiration" TIMESTAMP WITH TIME ZONE NOT NULL,
                "statut" "public"."statut_garantie_enum" NOT NULL DEFAULT 'active',
                "pourcentage_restant" double precision NOT NULL DEFAULT '100',
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_garanties_id" PRIMARY KEY ("id"),
                CONSTRAINT "UQ_garanties_produit_id" UNIQUE ("produit_id"),
                CONSTRAINT "FK_garanties_produit" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_garanties_beneficiaire" FOREIGN KEY ("beneficiaire_id") REFERENCES "beneficiaires"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
                CONSTRAINT "FK_garanties_utilisateur" FOREIGN KEY ("utilisateur_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_garanties_produit_id" ON "garanties" ("produit_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_garanties_beneficiaire_id" ON "garanties" ("beneficiaire_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_garanties_utilisateur_id" ON "garanties" ("utilisateur_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_garanties_date_expiration" ON "garanties" ("date_expiration")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_garanties_statut" ON "garanties" ("statut")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_garanties_statut"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_garanties_date_expiration"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_garanties_utilisateur_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_garanties_beneficiaire_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_garanties_produit_id"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "garanties"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_garantie_enum"`);
    }
}
