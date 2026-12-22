import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPhoneAndPinHashToUsers1796752635623 implements MigrationInterface {
    name = 'AddPhoneAndPinHashToUsers1796752635623'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "telephone" character varying(30)`);
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "code_pin_hash" character varying(255)`);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_aacbcbfc16077f6b485951adfb" ON "users" ("telephone")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_aacbcbfc16077f6b485951adfb"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "code_pin_hash"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "telephone"`);
    }
}
