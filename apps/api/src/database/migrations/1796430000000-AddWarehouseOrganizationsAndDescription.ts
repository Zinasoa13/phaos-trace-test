import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWarehouseOrganizationsAndDescription1796430000000
  implements MigrationInterface
{
  name = 'AddWarehouseOrganizationsAndDescription1796430000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "entrepots" ADD "description" text`,
    );
    await queryRunner.query(
      `CREATE TABLE "entrepots_organizations" (
        "entrepot_id" uuid NOT NULL,
        "organization_id" uuid NOT NULL,
        CONSTRAINT "PK_entrepots_organizations" PRIMARY KEY ("entrepot_id", "organization_id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_entrepots_organizations_entrepot_id" ON "entrepots_organizations" ("entrepot_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_entrepots_organizations_organization_id" ON "entrepots_organizations" ("organization_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots_organizations" ADD CONSTRAINT "FK_entrepots_organizations_entrepot" FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots_organizations" ADD CONSTRAINT "FK_entrepots_organizations_organization" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "entrepots_organizations" DROP CONSTRAINT "FK_entrepots_organizations_organization"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots_organizations" DROP CONSTRAINT "FK_entrepots_organizations_entrepot"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_entrepots_organizations_organization_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_entrepots_organizations_entrepot_id"`,
    );
    await queryRunner.query(`DROP TABLE "entrepots_organizations"`);
    await queryRunner.query(
      `ALTER TABLE "entrepots" DROP COLUMN "description"`,
    );
  }
}
