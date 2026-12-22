import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Suppression du rôle utilisateur BAILLEUR (ex-DONOR) et du circuit de
 * validation manuelle des comptes institutionnels.
 *
 * Les organisations de type BAILLEUR, les profils bailleurs et les
 * financements de projets restent inchangés : seul le rôle applicatif
 * permettant de se connecter à l'interface Web est retiré.
 */
export class RemoveBailleurRoleAndManualValidation1796830000000
  implements MigrationInterface
{
  name = 'RemoveBailleurRoleAndManualValidation1796830000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Changement de mot de passe obligatoire à la première connexion.
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "doit_changer_mot_de_passe" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "doit_changer_mot_de_passe" SET DEFAULT true`,
    );

    // 2. Nettoyage des métadonnées de validation manuelle des comptes.
    await queryRunner.query(`
      UPDATE "ministry_profiles"
      SET "metadata" = ((("metadata" - 'statutValidation') - 'validePar') - 'dateValidation') - 'motifRejet'
      WHERE "metadata" IS NOT NULL
    `);
    await queryRunner.query(`
      UPDATE "donor_profiles"
      SET "metadata" = ((("metadata" - 'statutValidation') - 'validePar') - 'dateValidation') - 'motifRejet'
      WHERE "metadata" IS NOT NULL
    `);

    // 3. S'assurer qu'un rôle MINISTERE existe pour réaffecter d'éventuels
    //    comptes BAILLEUR avant de supprimer le rôle.
    await queryRunner.query(`
      INSERT INTO "roles" ("id", "name", "label", "description", "isSystem", "createdAt", "updatedAt")
      SELECT uuid_generate_v4(), 'MINISTERE', 'Ministère / Régulateur',
             'Cartographie institutionnelle, reporting et KPIs autorisés.', true, now(), now()
      WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "name" = 'MINISTERE')
    `);

    // Les comptes BAILLEUR/DONOR existants ne doivent plus avoir accès au Web :
    // ils sont réaffectés au rôle MINISTERE, désactivés et archivés.
    await queryRunner.query(`
      UPDATE "users" u
      SET "roleId" = (SELECT "id" FROM "roles" WHERE "name" = 'MINISTERE' LIMIT 1),
          "isActive" = false,
          "deletedAt" = COALESCE(u."deletedAt", now())
      WHERE u."roleId" IN (
        SELECT "id" FROM "roles"
        WHERE "name"::text IN ('BAILLEUR', 'DONOR')
      )
    `);

    // 4. Supprimer le rôle BAILLEUR et ses permissions.
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "roleId" IN (SELECT "id" FROM "roles" WHERE "name" = 'BAILLEUR')
    `);
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "roleId" IN (
        SELECT "id" FROM "roles" WHERE "name"::text = 'DONOR'
      )
    `);
    await queryRunner.query(
      `DELETE FROM "roles" WHERE "name"::text IN ('BAILLEUR', 'DONOR')`,
    );

    // 5. Reconstruire le type enum sans la valeur BAILLEUR.
    //    Supprimer temporairement la vue `utilisateurs` qui dépend de roles.name.
    await queryRunner.query(`DROP VIEW IF EXISTS "utilisateurs"`);
    await queryRunner.query(
      `ALTER TYPE "roles_name_enum" RENAME TO "roles_name_enum_old"`,
    );
    await queryRunner.query(`
      CREATE TYPE "roles_name_enum" AS ENUM(
        'SUPERADMIN',
        'RESPONSABLE_ENTREPRISE',
        'RESPONSABLE_STOCK',
        'AGENT_TERRAIN',
        'MINISTERE',
        'REVENDEUR'
      )
    `);
    await queryRunner.query(
      `ALTER TABLE "roles" ALTER COLUMN "name" TYPE varchar USING "name"::text`,
    );
    await queryRunner.query(`
      ALTER TABLE "roles"
      ALTER COLUMN "name" TYPE "roles_name_enum"
      USING "name"::text::"roles_name_enum"
    `);
    await queryRunner.query(`DROP TYPE "roles_name_enum_old"`);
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
    // 1. Réintroduire la valeur BAILLEUR dans l'enum des rôles.
    await queryRunner.query(`DROP VIEW IF EXISTS "utilisateurs"`);
    await queryRunner.query(
      `ALTER TYPE "roles_name_enum" RENAME TO "roles_name_enum_old"`,
    );
    await queryRunner.query(`
      CREATE TYPE "roles_name_enum" AS ENUM(
        'SUPERADMIN',
        'RESPONSABLE_ENTREPRISE',
        'RESPONSABLE_STOCK',
        'AGENT_TERRAIN',
        'MINISTERE',
        'REVENDEUR',
        'BAILLEUR'
      )
    `);
    await queryRunner.query(
      `ALTER TABLE "roles" ALTER COLUMN "name" TYPE varchar USING "name"::text`,
    );
    await queryRunner.query(`
      ALTER TABLE "roles"
      ALTER COLUMN "name" TYPE "roles_name_enum"
      USING "name"::text::"roles_name_enum"
    `);
    await queryRunner.query(`DROP TYPE "roles_name_enum_old"`);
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

    // 2. Recréer le rôle BAILLEUR.
    await queryRunner.query(`
      INSERT INTO "roles" ("id", "name", "label", "description", "isSystem", "createdAt", "updatedAt")
      SELECT uuid_generate_v4(), 'BAILLEUR', 'Bailleur de Fonds',
             'Suivi des zones financées, subventions, impacts et durabilité.', true, now(), now()
      WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "name" = 'BAILLEUR')
    `);

    // 3. Supprimer la colonne de changement de mot de passe.
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "doit_changer_mot_de_passe"`,
    );
  }
}
