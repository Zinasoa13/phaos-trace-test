import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 4.2 — Création de la table `alertes_anomalies`.
 *
 * Crée les types ENUM :
 *  - `gravite_alerte_enum` : ('faible', 'moyenne', 'grave')
 *  - `couleur_alerte_enum` : ('vert', 'orange', 'rouge')
 *  - `statut_alerte_enum`  : ('ouverte', 'en_cours', 'resolue')
 *
 * Crée la table `alertes_anomalies` avec les index nécessaires pour le requêtage
 * en temps réel des incidents de sécurité (DOUBLON_QR, etc.).
 */
export class CreateAlertesAnomaliesTable1795694331888 implements MigrationInterface {
  name = 'CreateAlertesAnomaliesTable1795694331888';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Types ENUM
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "gravite_alerte_enum" AS ENUM ('faible', 'moyenne', 'grave');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "couleur_alerte_enum" AS ENUM ('vert', 'orange', 'rouge');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_alerte_enum" AS ENUM ('ouverte', 'en_cours', 'resolue');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 2. Table `alertes_anomalies`
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "alertes_anomalies" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "type_anomalie" VARCHAR(100) NOT NULL,
        "gravite" "gravite_alerte_enum" NOT NULL DEFAULT 'grave',
        "couleur" "couleur_alerte_enum" NOT NULL DEFAULT 'rouge',
        "statut" "statut_alerte_enum" NOT NULL DEFAULT 'ouverte',
        "description" TEXT NOT NULL,
        "date_detection" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "date_resolution" TIMESTAMPTZ NULL,
        "code_qr_id" UUID NULL,
        "numero_serie" VARCHAR(100) NULL,
        "produit_id" UUID NULL,
        "metadata" JSONB NULL,
        CONSTRAINT "PK_alertes_anomalies_id" PRIMARY KEY ("id")
      );
    `);

    // 3. Index
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_statut"
      ON "alertes_anomalies"("statut");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_couleur"
      ON "alertes_anomalies"("couleur");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_type"
      ON "alertes_anomalies"("type_anomalie");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_numero_serie"
      ON "alertes_anomalies"("numero_serie");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_alertes_anomalies_numero_serie";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_alertes_anomalies_type";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_alertes_anomalies_couleur";`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_alertes_anomalies_statut";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "alertes_anomalies";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_alerte_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "couleur_alerte_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "gravite_alerte_enum";`);
  }
}
