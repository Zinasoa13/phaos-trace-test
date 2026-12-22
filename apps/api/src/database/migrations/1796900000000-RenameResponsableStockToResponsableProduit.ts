import { MigrationInterface, QueryRunner } from "typeorm";

export class RenameResponsableStockToResponsableProduit1796900000000 implements MigrationInterface {
    name = 'RenameResponsableStockToResponsableProduit1796900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON e.enumtypid = t.oid
                    WHERE t.typname = 'roles_name_enum' AND e.enumlabel = 'RESPONSABLE_STOCK'
                ) THEN
                    ALTER TYPE "roles_name_enum" RENAME VALUE 'RESPONSABLE_STOCK' TO 'RESPONSABLE_PRODUIT';
                END IF;
            END $$;
        `);
        await queryRunner.query(`
            UPDATE "roles"
            SET "label" = 'Responsable produit',
                "updatedAt" = now()
            WHERE "name"::text = 'RESPONSABLE_PRODUIT'
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE "roles"
            SET "label" = 'Gestionnaire de Stock',
                "updatedAt" = now()
            WHERE "name"::text = 'RESPONSABLE_PRODUIT'
        `);
        await queryRunner.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON e.enumtypid = t.oid
                    WHERE t.typname = 'roles_name_enum' AND e.enumlabel = 'RESPONSABLE_PRODUIT'
                ) THEN
                    ALTER TYPE "roles_name_enum" RENAME VALUE 'RESPONSABLE_PRODUIT' TO 'RESPONSABLE_STOCK';
                END IF;
            END $$;
        `);
    }
}
