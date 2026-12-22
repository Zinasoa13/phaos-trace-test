import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 1.1 — Ajout des colonnes `sub_role`, `dolibarr_tiers_id` et de leur index sur la table `users`.
 *
 * Critères d'acceptation couverts :
 *  - `dolibarr_tiers_id` nullable, indexé → associe un utilisateur à un Tiers Dolibarr (entreprise ou bailleur)
 *  - `sub_role` nullable → permet de stocker le sous-rôle fonctionnel (ex. AGENT_DISTRIBUTION, AGENT_LOGISTIQUE)
 *  - Les index existants sur `username` (unique), `email` (unique) et `isActive` restent en place.
 *  - Le champ `isActive` est déjà à `true` par défaut — confirmé par la migration 1740000000000.
 */
export class AddSubRoleAndDolibarrTiersId1740000000001 implements MigrationInterface {
  name = 'AddSubRoleAndDolibarrTiersId1740000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Ajout de la colonne sub_role (VARCHAR nullable)
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "sub_role" VARCHAR(50);
    `);

    // 2. Ajout de la colonne dolibarr_tiers_id (VARCHAR nullable)
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "dolibarr_tiers_id" VARCHAR(100);
    `);

    // 3. Index sur dolibarr_tiers_id (non-unique car plusieurs utilisateurs peuvent appartenir à la même org Dolibarr)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_users_dolibarr_tiers_id"
      ON "users"("dolibarr_tiers_id")
      WHERE "dolibarr_tiers_id" IS NOT NULL;
    `);

    // 4. Vérification / recréation de la vue SQL `utilisateurs` exposant les colonnes avec les noms français
    //    attendus par la Tâche 1.1, sans casser les relations existantes.
    await queryRunner.query(`
      CREATE OR REPLACE VIEW "utilisateurs" AS
      SELECT
        u."id",
        u."username"           AS "nom_utilisateur",
        u."email",
        u."passwordHash"       AS "mot_de_passe_hash",
        r."name"               AS "role",
        u."sub_role"           AS "sous_role",
        u."dolibarr_tiers_id",
        u."isActive"           AS "est_actif",
        u."createdAt"          AS "date_creation"
      FROM "users" u
      LEFT JOIN "roles" r ON u."roleId" = r."id";
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Suppression de la vue
    await queryRunner.query(`DROP VIEW IF EXISTS "utilisateurs";`);

    // Suppression de l'index
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_users_dolibarr_tiers_id";`);

    // Suppression des colonnes
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "dolibarr_tiers_id";`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "sub_role";`);
  }
}
