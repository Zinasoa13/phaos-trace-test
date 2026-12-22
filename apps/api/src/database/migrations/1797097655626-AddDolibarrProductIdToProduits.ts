import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDolibarrProductIdToProduits1797097655626 implements MigrationInterface {
    name = 'AddDolibarrProductIdToProduits1797097655626'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "produits"
            ADD COLUMN IF NOT EXISTS "id_dolibarr" integer NULL
        `);

        await queryRunner.query(`
            CREATE INDEX IF NOT EXISTS "IDX_produits_id_dolibarr"
            ON "produits" ("id_dolibarr")
            WHERE "id_dolibarr" IS NOT NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DROP INDEX IF EXISTS "public"."IDX_produits_id_dolibarr"
        `);

        await queryRunner.query(`
            ALTER TABLE "produits"
            DROP COLUMN IF EXISTS "id_dolibarr"
        `);
    }
}