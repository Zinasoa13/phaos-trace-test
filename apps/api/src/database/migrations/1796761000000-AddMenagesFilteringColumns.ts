import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMenagesFilteringColumns1796761000000 implements MigrationInterface {
    name = 'AddMenagesFilteringColumns1796761000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "type_operation" character varying(30)`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "statut_validation" character varying(30) NOT NULL DEFAULT 'NON_VALIDEE'`);

        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_beneficiaires_type_operation" ON "beneficiaires" ("type_operation")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_beneficiaires_statut_validation" ON "beneficiaires" ("statut_validation")`);

        await queryRunner.query(`
            UPDATE "beneficiaires"
            SET "type_operation" = 'DISTRIBUTION'
            WHERE "distribution_id" IS NOT NULL AND "type_operation" IS NULL
        `);
        await queryRunner.query(`
            UPDATE "beneficiaires"
            SET "type_operation" = 'VENTE'
            WHERE "distribution_id" IS NULL AND "statut_vente" = 'VALIDEE' AND "type_operation" IS NULL
        `);
        await queryRunner.query(`
            UPDATE "beneficiaires"
            SET "statut_validation" = 'VALIDEE'
            WHERE ("achat_validee" = true OR "statut_vente" = 'VALIDEE' OR "statut_achat" = 'validee')
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_beneficiaires_statut_validation"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_beneficiaires_type_operation"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "statut_validation"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "type_operation"`);
    }
}
