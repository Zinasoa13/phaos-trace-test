import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventaireRiskAlerts1795771195717
  implements MigrationInterface
{
  name = 'CreateInventaireRiskAlerts1795771195717';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Création de la table des alertes du module Inventaire
    await queryRunner.query(`
      CREATE TABLE "alertes" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "type_anomalie" varchar(120) NOT NULL,
        "gravite" varchar(30) NOT NULL DEFAULT 'moyenne',
        "couleur" varchar(20) NOT NULL DEFAULT 'orange',
        "statut" varchar(30) NOT NULL DEFAULT 'ouverte',
        "description" text NOT NULL,
        "controle_inventaire_id" uuid,
        "code_qr_id" uuid,
        "numero_serie" varchar(100),
        "produit_id" uuid,
        "metadata" jsonb,
        "date_detection" timestamptz NOT NULL DEFAULT now(),
        "date_resolution" timestamptz,
        CONSTRAINT "PK_alertes" PRIMARY KEY ("id")
      )
    `);

    // Index sur le type d'anomalie
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_type_anomalie"
      ON "alertes" ("type_anomalie")
    `);

    // Index sur la gravité
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_gravite"
      ON "alertes" ("gravite")
    `);

    // Index sur la couleur
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_couleur"
      ON "alertes" ("couleur")
    `);

    // Index sur le statut
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_statut"
      ON "alertes" ("statut")
    `);

    // Index sur le contrôle d'inventaire
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_controle_inventaire"
      ON "alertes" ("controle_inventaire_id")
    `);

    // Index sur le code QR
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_code_qr"
      ON "alertes" ("code_qr_id")
    `);

    // Index sur le numéro de série
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_numero_serie"
      ON "alertes" ("numero_serie")
    `);

    // Index sur le produit
    await queryRunner.query(`
      CREATE INDEX "IDX_alertes_produit"
      ON "alertes" ("produit_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Suppression uniquement de la table créée par cette migration
    await queryRunner.query(`
      DROP TABLE IF EXISTS "alertes"
    `);
  }
}