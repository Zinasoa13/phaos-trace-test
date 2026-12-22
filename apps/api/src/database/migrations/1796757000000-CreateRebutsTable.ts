import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateRebutsTable1796757000000 implements MigrationInterface {
    name = 'CreateRebutsTable1796757000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "rebuts" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "produit_id" uuid NOT NULL,
                "agent_id" uuid NOT NULL,
                "entrepot_id" uuid NOT NULL,
                "motif" text NOT NULL,
                "latitude" double precision NOT NULL,
                "longitude" double precision NOT NULL,
                "date_rebut" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_rebuts_id" PRIMARY KEY ("id"),
                CONSTRAINT "FK_rebuts_produit" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_rebuts_agent" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_rebuts_entrepot" FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_rebuts_produit_id" ON "rebuts" ("produit_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_rebuts_agent_id" ON "rebuts" ("agent_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_rebuts_entrepot_id" ON "rebuts" ("entrepot_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_rebuts_date_rebut" ON "rebuts" ("date_rebut")`);

        await queryRunner.query(`ALTER TYPE "public"."type_source_piece_preuve_enum" ADD VALUE IF NOT EXISTS 'rebut'`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" ADD COLUMN IF NOT EXISTS "rebut_id" uuid`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_pieces_preuve_rebut_id" ON "pieces_preuve" ("rebut_id")`);
        await queryRunner.query(`DO $$ BEGIN ALTER TABLE "pieces_preuve" ADD CONSTRAINT "FK_pieces_preuve_rebut" FOREIGN KEY ("rebut_id") REFERENCES "rebuts"("id") ON DELETE CASCADE ON UPDATE NO ACTION; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP CONSTRAINT IF EXISTS "FK_pieces_preuve_rebut"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_pieces_preuve_rebut_id"`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP COLUMN IF EXISTS "rebut_id"`);

        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_rebuts_date_rebut"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_rebuts_entrepot_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_rebuts_agent_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_rebuts_produit_id"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "rebuts"`);
    }
}
