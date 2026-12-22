import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration : Tâche 2.1 — Modélisation des entités d'importation, lots et produits.
 *
 * Crée les tables :
 *  - `lots_import` : historique et intégrité des fichiers importés (hash SHA-256)
 *  - `lots_produit` : regroupements de lots techniques
 *  - `produits` : caractéristiques techniques des foyers (FLOAT pour masse, rendement, économie),
 *    statut conformité, statut stock, unités en transit, index unique sur numero_serie
 *    et clés étrangères vers lots_import et lots_produit.
 */
export class CreateLotsImportLotsProduitProduits1740000000002 implements MigrationInterface {
  name = 'CreateLotsImportLotsProduitProduits1740000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Types ENUM
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_lot_import_enum" AS ENUM ('en_cours', 'valide', 'rejete');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_conformite_enum" AS ENUM ('en_attente', 'conforme', 'non_conforme');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_stock_enum" AS ENUM ('en_attente', 'en_stock', 'en_transit', 'distribue', 'reforme');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 2. Table `lots_import`
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "lots_import" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "nom_fichier" VARCHAR(255) NOT NULL,
        "empreinte_fichier" VARCHAR(64) NOT NULL,
        "nombre_lignes" INTEGER NOT NULL DEFAULT 0,
        "statut" "statut_lot_import_enum" NOT NULL DEFAULT 'en_cours',
        "date_creation" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_lots_import_id" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_lots_import_empreinte"
      ON "lots_import"("empreinte_fichier");
    `);

    // 3. Table `lots_produit`
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "lots_produit" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "code_lot" VARCHAR(100) NOT NULL,
        "id_entreprise_ref" UUID NULL,
        "signature_caracteristiques" VARCHAR(255) NULL,
        "date_creation" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_lots_produit_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_lots_produit_code_lot" UNIQUE ("code_lot")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_lots_produit_entreprise"
      ON "lots_produit"("id_entreprise_ref");
    `);

    // 4. Table `produits`
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "produits" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "numero_serie" VARCHAR(100) NOT NULL,
        "reference_lot" VARCHAR(100) NULL,
        "categorie" VARCHAR(100) NULL,
        "modele" VARCHAR(100) NOT NULL,
        "combustible" VARCHAR(100) NULL,
        "materiau" VARCHAR(100) NULL,
        "prix_indicatif" NUMERIC(12, 2) NULL,
        "masse" DOUBLE PRECISION NULL,
        "rendement" DOUBLE PRECISION NULL,
        "economie_combustible" DOUBLE PRECISION NULL,
        "dimensions" VARCHAR(100) NULL,
        "statut_conformite" "statut_conformite_enum" NOT NULL DEFAULT 'en_attente',
        "statut_stock" "statut_stock_enum" NOT NULL DEFAULT 'en_attente',
        "unites_en_transit" INTEGER NOT NULL DEFAULT 0,
        "lot_import_id" UUID NULL,
        "lot_produit_id" UUID NULL,
        "date_creation" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "date_mise_a_jour" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_produits_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_produits_numero_serie" UNIQUE ("numero_serie")
      );
    `);

    // 5. Index sur `produits`
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_produits_numero_serie"
      ON "produits"("numero_serie");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_produits_lot_import_id"
      ON "produits"("lot_import_id");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_produits_lot_produit_id"
      ON "produits"("lot_produit_id");
    `);

    // 6. Clés étrangères avec ON DELETE SET NULL
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "produits"
        ADD CONSTRAINT "FK_produits_lots_import"
        FOREIGN KEY ("lot_import_id") REFERENCES "lots_import"("id")
        ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "produits"
        ADD CONSTRAINT "FK_produits_lots_produit"
        FOREIGN KEY ("lot_produit_id") REFERENCES "lots_produit"("id")
        ON DELETE SET NULL;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "produits" DROP CONSTRAINT IF EXISTS "FK_produits_lots_produit";`);
    await queryRunner.query(`ALTER TABLE "produits" DROP CONSTRAINT IF EXISTS "FK_produits_lots_import";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "produits";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "lots_produit";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "lots_import";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_stock_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_conformite_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_lot_import_enum";`);
  }
}
