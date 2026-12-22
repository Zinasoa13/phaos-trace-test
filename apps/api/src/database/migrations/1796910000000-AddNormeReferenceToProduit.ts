import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNormeReferenceToProduit1796910000000
  implements MigrationInterface
{
  name = 'AddNormeReferenceToProduit1796910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" ADD "norme_reference" character varying(150)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" DROP COLUMN "norme_reference"`,
    );
  }
}
