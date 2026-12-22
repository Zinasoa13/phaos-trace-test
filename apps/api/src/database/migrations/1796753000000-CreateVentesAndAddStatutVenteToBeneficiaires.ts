import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateVentesAndAddStatutVenteToBeneficiaires1796753000000 implements MigrationInterface {
    name = 'CreateVentesAndAddStatutVenteToBeneficiaires1796753000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."statut_vente_menage_enum" AS ENUM('NON_VALIDEE', 'VALIDEE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD COLUMN IF NOT EXISTS "statut_vente" "public"."statut_vente_menage_enum" NOT NULL DEFAULT 'NON_VALIDEE'`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_beneficiaires_statut_vente" ON "beneficiaires" ("statut_vente")`);

        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."type_vente_enum" AS ENUM('VENTE_REVENDEUR', 'VENTE_MENAGE_AGENT', 'VENTE_MENAGE_REVENDEUR'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."moyen_paiement_vente_enum" AS ENUM('ESPECES', 'MOBILE_MONEY', 'VIREMENT', 'AUTRE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
        await queryRunner.query(`DO $$ BEGIN CREATE TYPE "public"."statut_paiement_vente_enum" AS ENUM('paye'); EXCEPTION WHEN duplicate_object THEN NULL; END $$`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "ventes" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "type_vente" "public"."type_vente_enum" NOT NULL,
                "vendeur_agent_id" uuid NOT NULL,
                "revendeur_cree_id" uuid,
                "menage_id" uuid,
                "qr_code_foyer" character varying(255),
                "nom_acheteur" character varying(255) NOT NULL,
                "telephone_acheteur" character varying(50) NOT NULL,
                "adresse_village_fokontany" text NOT NULL,
                "taille_menage" integer,
                "prix_unitaire" numeric(12,2) NOT NULL DEFAULT '0',
                "montant_total" numeric(12,2) NOT NULL DEFAULT '0',
                "moyen_paiement" "public"."moyen_paiement_vente_enum" NOT NULL DEFAULT 'ESPECES',
                "statut_paiement" "public"."statut_paiement_vente_enum" NOT NULL DEFAULT 'paye',
                "latitude" double precision NOT NULL,
                "longitude" double precision NOT NULL,
                "date_vente" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_ventes_id" PRIMARY KEY ("id"),
                CONSTRAINT "FK_ventes_vendeur_agent" FOREIGN KEY ("vendeur_agent_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_ventes_revendeur_cree" FOREIGN KEY ("revendeur_cree_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
                CONSTRAINT "FK_ventes_menage" FOREIGN KEY ("menage_id") REFERENCES "beneficiaires"("id") ON DELETE SET NULL ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_type_vente" ON "ventes" ("type_vente")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_vendeur_agent_id" ON "ventes" ("vendeur_agent_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_revendeur_cree_id" ON "ventes" ("revendeur_cree_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_menage_id" ON "ventes" ("menage_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_qr_code_foyer" ON "ventes" ("qr_code_foyer")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_telephone_acheteur" ON "ventes" ("telephone_acheteur")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_ventes_date_vente" ON "ventes" ("date_vente")`);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "vente_produits" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "vente_id" uuid NOT NULL,
                "produit_id" uuid NOT NULL,
                "code_qr_id" uuid,
                "numero_serie" character varying(120),
                "quantite" integer NOT NULL DEFAULT 1,
                "prix_unitaire" numeric(12,2),
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                CONSTRAINT "PK_vente_produits_id" PRIMARY KEY ("id"),
                CONSTRAINT "FK_vente_produits_vente" FOREIGN KEY ("vente_id") REFERENCES "ventes"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
                CONSTRAINT "FK_vente_produits_produit" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
                CONSTRAINT "FK_vente_produits_code_qr" FOREIGN KEY ("code_qr_id") REFERENCES "codes_qr"("id") ON DELETE SET NULL ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_vente_produits_vente_produit" ON "vente_produits" ("vente_id", "produit_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_vente_produits_vente_id" ON "vente_produits" ("vente_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_vente_produits_produit_id" ON "vente_produits" ("produit_id")`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_vente_produits_code_qr_id" ON "vente_produits" ("code_qr_id")`);

        await queryRunner.query(`ALTER TYPE "public"."type_source_piece_preuve_enum" ADD VALUE IF NOT EXISTS 'vente'`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" ADD COLUMN IF NOT EXISTS "vente_id" uuid`);
        await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_pieces_preuve_vente_id" ON "pieces_preuve" ("vente_id")`);
        await queryRunner.query(`DO $$ BEGIN ALTER TABLE "pieces_preuve" ADD CONSTRAINT "FK_pieces_preuve_vente" FOREIGN KEY ("vente_id") REFERENCES "ventes"("id") ON DELETE CASCADE ON UPDATE NO ACTION; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP CONSTRAINT IF EXISTS "FK_pieces_preuve_vente"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_pieces_preuve_vente_id"`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP COLUMN IF EXISTS "vente_id"`);

        await queryRunner.query(`DROP TABLE IF EXISTS "vente_produits"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "ventes"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_paiement_vente_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."moyen_paiement_vente_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."type_vente_enum"`);

        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_beneficiaires_statut_vente"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN IF EXISTS "statut_vente"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_vente_menage_enum"`);
    }
}
