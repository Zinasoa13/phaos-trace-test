import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDistributionsTable1795771195718
  implements MigrationInterface
{
  name = 'CreateDistributionsTable1795771195718';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. ENUM canal_distribution_enum :
    // Création uniquement s'il n'existe pas déjà.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = 'canal_distribution_enum'
            AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."canal_distribution_enum"
          AS ENUM ('gratuit', 'subventionne');
        END IF;
      END
      $$;
    `);

    // 2. ENUM statut_paiement_distribution_enum :
    // Création uniquement s'il n'existe pas déjà.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = 'statut_paiement_distribution_enum'
            AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."statut_paiement_distribution_enum"
          AS ENUM ('non_applicable', 'en_attente', 'paye');
        END IF;
      END
      $$;
    `);

    // 3. Table distributions :
    // Création uniquement si elle n'existe pas.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "distributions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "canal" "public"."canal_distribution_enum" NOT NULL,
        "produit_id" uuid NOT NULL,
        "beneficiaire" character varying(255) NOT NULL,
        "nom_beneficiaire" character varying(150) NOT NULL,
        "prenom_beneficiaire" character varying(150) NOT NULL,
        "piece_identite" character varying(120) NOT NULL,
        "nom_projet" character varying(255) NOT NULL,
        "type_projet" character varying(150) NOT NULL,
        "responsable_financement" character varying(255) NOT NULL,
        "responsable_distributeur" character varying(255) NOT NULL,
        "region" character varying(150) NOT NULL,
        "commune" character varying(150) NOT NULL,
        "district" character varying(150) NOT NULL,
        "localite" character varying(255) NOT NULL,
        "prix" double precision,
        "statut_paiement" "public"."statut_paiement_distribution_enum"
          NOT NULL DEFAULT 'non_applicable',
        "latitude" double precision,
        "longitude" double precision,
        "date_distribution" TIMESTAMP WITH TIME ZONE NOT NULL,
        "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),

        CONSTRAINT "PK_distributions_id"
          PRIMARY KEY ("id"),

        CONSTRAINT "UQ_distributions_produit_id"
          UNIQUE ("produit_id"),

        CONSTRAINT "CHK_distribution_integrite_canal_paiement"
          CHECK (
            (
              "canal" = 'gratuit'
              AND "statut_paiement" = 'non_applicable'
            )
            OR
            (
              "canal" = 'subventionne'
              AND "prix" IS NOT NULL
              AND "prix" >= 0
              AND "statut_paiement" IN ('en_attente', 'paye')
            )
          ),

        CONSTRAINT "CHK_distributions_coordonnees"
          CHECK (
            (
              "latitude" IS NULL
              AND "longitude" IS NULL
            )
            OR
            (
              "latitude" IS NOT NULL
              AND "longitude" IS NOT NULL
              AND "latitude" BETWEEN -90 AND 90
              AND "longitude" BETWEEN -180 AND 180
            )
          ),

        CONSTRAINT "FK_distributions_produit"
          FOREIGN KEY ("produit_id")
          REFERENCES "produits"("id")
          ON DELETE RESTRICT
          ON UPDATE NO ACTION
      );
    `);

    // 4. Ajout des 4 colonnes manquantes dans la table existante.
    // IF NOT EXISTS évite les erreurs si elles sont déjà présentes.

    await queryRunner.query(`
      ALTER TABLE "distributions"
      ADD COLUMN IF NOT EXISTS "nom_beneficiaire"
      character varying(150) NOT NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "distributions"
      ADD COLUMN IF NOT EXISTS "prenom_beneficiaire"
      character varying(150) NOT NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "distributions"
      ADD COLUMN IF NOT EXISTS "piece_identite"
      character varying(120) NOT NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "distributions"
      ADD COLUMN IF NOT EXISTS "localite"
      character varying(255) NOT NULL;
    `);

    // 5. Index de la table distributions.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_distributions_region"
      ON "distributions" ("region");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_distributions_region_commune_district"
      ON "distributions" ("region", "commune", "district");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_distributions_date_distribution_column"
      ON "distributions" ("date_distribution");
    `);

    // 6. Relation avec pieces_preuve.
    // La colonne est ajoutée seulement si elle n'existe pas.
    await queryRunner.query(`
      ALTER TABLE "pieces_preuve"
      ADD COLUMN IF NOT EXISTS "distribution_id" uuid;
    `);

    // 7. Index distribution_id.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_pieces_preuve_distribution_id"
      ON "pieces_preuve" ("distribution_id");
    `);

    // 8. FK de pieces_preuve vers distributions.
    // Ajout uniquement si la contrainte n'existe pas.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'FK_pieces_preuve_distribution'
            AND conrelid = 'public.pieces_preuve'::regclass
        ) THEN
          ALTER TABLE "pieces_preuve"
          ADD CONSTRAINT "FK_pieces_preuve_distribution"
          FOREIGN KEY ("distribution_id")
          REFERENCES "distributions"("id")
          ON DELETE CASCADE
          ON UPDATE NO ACTION;
        END IF;
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    /*
     * Migration de réconciliation d'une structure déjà existante.
     *
     * Les tables, ENUM, contraintes et index existaient avant
     * l'enregistrement de cette migration par TypeORM.
     *
     * Le down() est volontairement non destructif afin de ne pas
     * supprimer des structures préexistantes ou des données créées
     * après l'exécution de cette migration.
     */
  }
}