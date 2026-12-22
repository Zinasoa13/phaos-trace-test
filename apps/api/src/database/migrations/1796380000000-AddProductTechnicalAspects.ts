import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductTechnicalAspects1796380000000
  implements MigrationInterface
{
  name = 'AddProductTechnicalAspects1796380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" ADD "aspects_techniques" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN "aspects_techniques"`,
    );
  }
}
