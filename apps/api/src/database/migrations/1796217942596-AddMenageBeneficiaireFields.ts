import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMenageBeneficiaireFields1796217942596 implements MigrationInterface {
    name = 'AddMenageBeneficiaireFields1796217942596'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`CREATE TABLE "beneficiaires" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "district" character varying(150), "commune" character varying(150), "nom_chef_menage" character varying(150) NOT NULL, "sexe" character varying(30), "nombre_personnes" integer, "nombre_adultes" integer, "nombre_enfants" integer, "situation_professionnelle" character varying(150), "cin" character varying(50), "adresse" text, "type_foyer" character varying(150), "produit_id" uuid, "nom" character varying(150), "entreprise" character varying(120), "telephone" character varying(50), "village" character varying(150), "region" character varying(150), "menage" character varying(150), "achat_validee" boolean NOT NULL DEFAULT false, "statut_achat" character varying(30) NOT NULL DEFAULT 'non_validee', "lot_import_id" uuid, "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_fe3d8ef1cfca5a09934e0b419db" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a9a6850dd90a0e683e13675917" ON "beneficiaires"  ("district") `);
        await queryRunner.query(`CREATE INDEX "IDX_9e4fa9d45b3ea154166f5c2066" ON "beneficiaires"  ("commune") `);
        await queryRunner.query(`CREATE INDEX "IDX_de89e06814b88f6ec7a0a5f87d" ON "beneficiaires"  ("nom_chef_menage") `);
        await queryRunner.query(`CREATE INDEX "IDX_a582fd38683aacbcca126cd7ec" ON "beneficiaires"  ("cin") `);
        await queryRunner.query(`CREATE INDEX "IDX_4b908ce339c39e02d43e5308a6" ON "beneficiaires"  ("type_foyer") `);
        await queryRunner.query(`CREATE INDEX "IDX_a7f0e35f5b3e168db39df1f72a" ON "beneficiaires"  ("produit_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_8e29bcf3d7e322852042a3036f" ON "beneficiaires"  ("nom") `);
        await queryRunner.query(`CREATE INDEX "IDX_bdb53cf18afa74ae7c2f44b7c5" ON "beneficiaires"  ("entreprise") `);
        await queryRunner.query(`CREATE INDEX "IDX_5ef9fff66a74e6046e00a4a1b5" ON "beneficiaires"  ("telephone") `);
        await queryRunner.query(`CREATE INDEX "IDX_ac89f2000b3eff6c3a2a133a8c" ON "beneficiaires"  ("village") `);
        await queryRunner.query(`CREATE INDEX "IDX_e9f2183ca4f1d2ee620baa4a87" ON "beneficiaires"  ("region") `);
        await queryRunner.query(`CREATE INDEX "IDX_e504898bd16f509709c542173d" ON "beneficiaires"  ("menage") `);
        await queryRunner.query(`CREATE INDEX "IDX_5fc12a88f923239d2ed8eccef3" ON "beneficiaires"  ("statut_achat") `);
        await queryRunner.query(`CREATE INDEX "IDX_09579b691d7815fe2dff6f4879" ON "beneficiaires"  ("lot_import_id") `);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "stock_disponible"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "unites_en_transit"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "libelle_lieu"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "telephone_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "libelle_lieu" character varying(255) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom_contact" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "telephone_contact" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "stock_disponible" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "unites_en_transit" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(150) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "expeditions" ALTER COLUMN "photos_chargement" SET DEFAULT '[]'::jsonb`);
        await queryRunner.query(`ALTER TABLE "expeditions" ALTER COLUMN "photos_livraison" SET DEFAULT '[]'::jsonb`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots"  ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots"  ("code") `);
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD CONSTRAINT "FK_a7f0e35f5b3e168db39df1f72a1" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP CONSTRAINT "FK_a7f0e35f5b3e168db39df1f72a1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`ALTER TABLE "expeditions" ALTER COLUMN "photos_livraison" SET DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "expeditions" ALTER COLUMN "photos_chargement" SET DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(150) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "unites_en_transit"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "stock_disponible"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "telephone_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "libelle_lieu"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "telephone_contact" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom_contact" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "libelle_lieu" character varying(255) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "unites_en_transit" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "stock_disponible" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`DROP INDEX "public"."IDX_09579b691d7815fe2dff6f4879"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5fc12a88f923239d2ed8eccef3"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e504898bd16f509709c542173d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e9f2183ca4f1d2ee620baa4a87"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ac89f2000b3eff6c3a2a133a8c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5ef9fff66a74e6046e00a4a1b5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bdb53cf18afa74ae7c2f44b7c5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8e29bcf3d7e322852042a3036f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a7f0e35f5b3e168db39df1f72a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4b908ce339c39e02d43e5308a6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a582fd38683aacbcca126cd7ec"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_de89e06814b88f6ec7a0a5f87d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9e4fa9d45b3ea154166f5c2066"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a9a6850dd90a0e683e13675917"`);
        await queryRunner.query(`DROP TABLE "beneficiaires"`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots" USING btree ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots" USING btree ("code") `);
    }

}
