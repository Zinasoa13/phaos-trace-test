import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWarehouseAssignmentToUsers1796860000000
  implements MigrationInterface
{
  name = 'AddWarehouseAssignmentToUsers1796860000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "entrepot_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_users_entrepot_id" ON "users" ("entrepot_id")`,
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'FK_users_entrepot_id'
        ) THEN
          ALTER TABLE "users"
          ADD CONSTRAINT "FK_users_entrepot_id"
          FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id")
          ON DELETE SET NULL;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "FK_users_entrepot_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_users_entrepot_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "entrepot_id"`,
    );
  }
}
