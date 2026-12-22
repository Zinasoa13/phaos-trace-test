import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddConformiteToProduit1796920000000
  implements MigrationInterface
{
  name = 'AddConformiteToProduit1796920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" ADD "conformite" character varying(150)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN "conformite"`,
    );
  }
}
