import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Remplacement SAV : un foyer défectueux est remplacé par un produit neuf.
 * La table conserve le lien ancien → nouveau produit, le ménage (ou la vente
 * de l'acheteur), l'état de garantie et le prix facturé hors garantie.
 */
export class CreateRemplacementsSav1797600000000 implements MigrationInterface {
  name = 'CreateRemplacementsSav1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "remplacements" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "ancien_produit_id" uuid NOT NULL,
        "nouveau_produit_id" uuid NOT NULL,
        "menage_id" uuid NULL,
        "vente_id" uuid NULL,
        "agent_id" uuid NOT NULL,
        "entrepot_id" uuid NOT NULL,
        "sous_garantie" boolean NOT NULL,
        "prix" numeric(12,2) NULL,
        "prix_indicatif" numeric(12,2) NULL,
        "motif" text NOT NULL,
        "latitude" double precision NOT NULL,
        "longitude" double precision NOT NULL,
        "region" varchar(150) NULL,
        "date_remplacement" timestamptz NOT NULL DEFAULT now(),
        "date_creation" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_remplacements_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_remplacements_produits_distincts"
          CHECK ("ancien_produit_id" <> "nouveau_produit_id"),
        CONSTRAINT "CHK_remplacements_prix_positif"
          CHECK ("prix" IS NULL OR "prix" >= 0),
        CONSTRAINT "FK_remplacements_ancien_produit" FOREIGN KEY ("ancien_produit_id")
          REFERENCES "produits" ("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_remplacements_nouveau_produit" FOREIGN KEY ("nouveau_produit_id")
          REFERENCES "produits" ("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_remplacements_menage" FOREIGN KEY ("menage_id")
          REFERENCES "beneficiaires" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_remplacements_vente" FOREIGN KEY ("vente_id")
          REFERENCES "ventes" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_remplacements_agent" FOREIGN KEY ("agent_id")
          REFERENCES "users" ("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_remplacements_entrepot" FOREIGN KEY ("entrepot_id")
          REFERENCES "entrepots" ("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_remplacements_ancien_produit_id" ON "remplacements" ("ancien_produit_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_remplacements_nouveau_produit_id" ON "remplacements" ("nouveau_produit_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_remplacements_menage_id" ON "remplacements" ("menage_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_remplacements_vente_id" ON "remplacements" ("vente_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_remplacements_date_remplacement" ON "remplacements" ("date_remplacement")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "remplacements"`);
  }
}
