import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateRetoursTable1796756000000 implements MigrationInterface {
    name = 'CreateRetoursTable1796756000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "retours" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "produit_id" uuid NOT NULL,
                "agent_id" uuid NOT NULL,
                "entrepot_id" uuid NOT NULL,
                "motif" text NOT NULL,
                "latitude" double precision NOT NULL,
                "longitude" double precision NOT NULL,
                "date_retour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_retours_id" PRIMARY KEY ("id"),
                CONSTRAINT "FK_retours_produit" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_retours_agent" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_retours_entrepot" FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_retours_produit_id" ON "retours" ("produit_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_retours_agent_id" ON "retours" ("agent_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_retours_entrepot_id" ON "retours" ("entrepot_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_retours_date_retour" ON "retours" ("date_retour")`);

        await queryRunner.query(`ALTER TYPE "public"."type_source_piece_preuve_enum" ADD VALUE IF NOT EXISTS 'retour'`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" ADD COLUMN IF NOT EXISTS "retour_id" uuid`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_pieces_preuve_retour_id" ON "pieces_preuve" ("retour_id")`);
        await queryRunner.query(`DO $$ BEGIN ALTER TABLE "pieces_preuve" ADD CONSTRAINT "FK_pieces_preuve_retour" FOREIGN KEY ("retour_id") REFERENCES "retours"("id") ON DELETE CASCADE ON UPDATE NO ACTION; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP CONSTRAINT IF EXISTS "FK_pieces_preuve_retour"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_pieces_preuve_retour_id"`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP COLUMN IF EXISTS "retour_id"`);

        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_retours_date_retour"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_retours_entrepot_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_retours_agent_id"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_retours_produit_id"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "retours"`);
    }
}
