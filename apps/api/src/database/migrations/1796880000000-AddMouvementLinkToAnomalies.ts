import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tâche 20.1 — Liaison des anomalies aux mouvements produits.
 *
 * Ajoute l'identifiant et le type du mouvement métier (vente, distribution,
 * retour, rebut) à chaque anomalie, afin que la section Vérification puisse
 * calculer le statut d'un mouvement à partir de ses anomalies actives.
 *
 * Les anomalies existantes qui portaient déjà ces informations dans leur
 * colonne `metadata` sont rétro-remplies.
 */
export class AddMouvementLinkToAnomalies1796880000000
  implements MigrationInterface
{
  name = 'AddMouvementLinkToAnomalies1796880000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" ADD COLUMN IF NOT EXISTS "mouvement_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" ADD COLUMN IF NOT EXISTS "mouvement_type" varchar(50)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_mouvement_id" ON "alertes_anomalies" ("mouvement_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_alertes_anomalies_mouvement_type" ON "alertes_anomalies" ("mouvement_type")`,
    );

    // Rétro-remplissage depuis les métadonnées JSON.
    await queryRunner.query(`
      UPDATE "alertes_anomalies"
      SET "mouvement_id" = (metadata->>'mouvement_id')::uuid
      WHERE "mouvement_id" IS NULL
        AND metadata ? 'mouvement_id'
        AND metadata->>'mouvement_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    `);
    await queryRunner.query(`
      UPDATE "alertes_anomalies"
      SET "mouvement_type" = metadata->>'mouvement'
      WHERE "mouvement_type" IS NULL
        AND metadata ? 'mouvement'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_alertes_anomalies_mouvement_type"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_alertes_anomalies_mouvement_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" DROP COLUMN IF EXISTS "mouvement_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alertes_anomalies" DROP COLUMN IF EXISTS "mouvement_id"`,
    );
  }
}
