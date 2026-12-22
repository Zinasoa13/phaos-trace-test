import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotificationsTable1797200000000 implements MigrationInterface {
  name = 'CreateNotificationsTable1797200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notifications" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "destinataire_id" uuid NOT NULL,
        "type" varchar(80) NOT NULL,
        "niveau" varchar(20) NOT NULL,
        "titre" varchar(160) NOT NULL,
        "message" text NOT NULL,
        "lien" varchar(255) NULL,
        "metadata" jsonb NULL,
        "cle_dedup" varchar(200) NULL,
        "lue_le" timestamptz NULL,
        "effacee_le" timestamptz NULL,
        "date_creation" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_notifications_niveau" CHECK ("niveau" IN ('critique', 'importante', 'info', 'succes')),
        CONSTRAINT "FK_notifications_destinataire" FOREIGN KEY ("destinataire_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_notifications_destinataire_date"
      ON "notifications" ("destinataire_id", "date_creation")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_notifications_destinataire_cle"
      ON "notifications" ("destinataire_id", "cle_dedup")
      WHERE "cle_dedup" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_notifications_destinataire_cle"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_notifications_destinataire_date"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications"`);
  }
}
