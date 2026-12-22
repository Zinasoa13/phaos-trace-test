import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMenageIdToDistributions1796400000000
  implements MigrationInterface
{
  name = 'AddMenageIdToDistributions1796400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "distributions" ADD "menage_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_distributions_menage_id" ON "distributions" ("menage_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" ADD CONSTRAINT "FK_distributions_menage_id" FOREIGN KEY ("menage_id") REFERENCES "beneficiaires"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "distributions" DROP CONSTRAINT "FK_distributions_menage_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_distributions_menage_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" DROP COLUMN "menage_id"`,
    );
  }
}
