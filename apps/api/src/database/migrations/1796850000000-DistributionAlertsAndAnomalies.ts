import { MigrationInterface, QueryRunner } from 'typeorm';

export class DistributionAlertsAndAnomalies1796850000000
  implements MigrationInterface
{
  name = 'DistributionAlertsAndAnomalies1796850000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ventes" ADD COLUMN IF NOT EXISTS "facture_paiement_url" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" ADD COLUMN IF NOT EXISTS "facture_paiement_url" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" ADD COLUMN IF NOT EXISTS "alerte_regularisation_stock" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" ADD COLUMN IF NOT EXISTS "niveau_gravite" varchar(20) NOT NULL DEFAULT 'MOYENNE'`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" ADD COLUMN IF NOT EXISTS "niveau_gravite" varchar(20) NOT NULL DEFAULT 'CRITIQUE'`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" ADD COLUMN IF NOT EXISTS "traitee_le" timestamptz`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."couleur_alerte_enum" ADD VALUE IF NOT EXISTS 'jaune'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."statut_alerte_enum" ADD VALUE IF NOT EXISTS 'TRAITEE'`,
    );
    await queryRunner.query(`
      UPDATE "alertes"
      SET "niveau_gravite" = CASE
        WHEN "type_anomalie" IN ('STOCK_NEGATIF', 'DOUBLON_QR', 'COLLISION_PRODUIT', 'CORRUPTED_PAYLOAD', 'UNAUTHORIZED_ACTIVATION', 'RETARD_PROJET_DISTRIBUTION') THEN 'CRITIQUE'
        WHEN "type_anomalie" IN ('LOT_INSUFFISANT', 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION', 'ECART_QUOTA_DISTRIBUTION') THEN 'ELEVEE'
        WHEN "gravite" = 'grave' THEN 'CRITIQUE'
        WHEN "gravite" = 'moyenne' THEN 'ELEVEE'
        ELSE 'MOYENNE'
      END
    `);
    await queryRunner.query(`
      UPDATE "alertes_anomalies"
      SET "niveau_gravite" = CASE
        WHEN "type_anomalie" IN ('STOCK_NEGATIF', 'DOUBLON_QR', 'COLLISION_PRODUIT', 'CORRUPTED_PAYLOAD', 'UNAUTHORIZED_ACTIVATION', 'RETARD_PROJET_DISTRIBUTION') THEN 'CRITIQUE'
        WHEN "type_anomalie" IN ('LOT_INSUFFISANT', 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION', 'ECART_QUOTA_DISTRIBUTION') THEN 'ELEVEE'
        WHEN "gravite" = 'grave' THEN 'CRITIQUE'
        WHEN "gravite" = 'moyenne' THEN 'ELEVEE'
        ELSE 'MOYENNE'
      END,
      "gravite" = CASE
        WHEN "type_anomalie" IN ('STOCK_NEGATIF', 'DOUBLON_QR', 'COLLISION_PRODUIT', 'CORRUPTED_PAYLOAD', 'UNAUTHORIZED_ACTIVATION', 'RETARD_PROJET_DISTRIBUTION') THEN 'grave'::"public"."gravite_alerte_enum"
        WHEN "type_anomalie" IN ('LOT_INSUFFISANT', 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION', 'ECART_QUOTA_DISTRIBUTION') THEN 'moyenne'::"public"."gravite_alerte_enum"
        ELSE "gravite"
      END,
      "couleur" = CASE
        WHEN "type_anomalie" IN ('STOCK_NEGATIF', 'DOUBLON_QR', 'COLLISION_PRODUIT', 'CORRUPTED_PAYLOAD', 'UNAUTHORIZED_ACTIVATION', 'RETARD_PROJET_DISTRIBUTION') THEN 'rouge'::"public"."couleur_alerte_enum"
        WHEN "type_anomalie" IN ('LOT_INSUFFISANT', 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION', 'ECART_QUOTA_DISTRIBUTION') THEN 'orange'::"public"."couleur_alerte_enum"
        ELSE "couleur"
      END
    `);
    await queryRunner.query(`
      UPDATE "alertes"
      SET "gravite" = CASE "niveau_gravite"
        WHEN 'CRITIQUE' THEN 'grave'
        WHEN 'ELEVEE' THEN 'moyenne'
        ELSE 'faible'
      END,
      "couleur" = CASE "niveau_gravite"
        WHEN 'CRITIQUE' THEN 'rouge'
        WHEN 'ELEVEE' THEN 'orange'
        ELSE 'jaune'
      END
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_alertes_niveau_gravite" ON "alertes" ("niveau_gravite")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_niveau_gravite" ON "alertes_anomalies" ("niveau_gravite")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_alertes_anomalies_niveau_gravite"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_alertes_niveau_gravite"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" DROP COLUMN IF EXISTS "traitee_le"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" DROP COLUMN IF EXISTS "niveau_gravite"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes" DROP COLUMN IF EXISTS "niveau_gravite"`,
    );
    await queryRunner.query(
      `ALTER TABLE "distributions" DROP COLUMN IF EXISTS "facture_paiement_url"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" DROP COLUMN IF EXISTS "alerte_regularisation_stock"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ventes" DROP COLUMN IF EXISTS "facture_paiement_url"`,
    );
  }
}
