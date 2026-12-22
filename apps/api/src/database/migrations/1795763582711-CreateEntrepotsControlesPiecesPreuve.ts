import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateEntrepotsControlesPiecesPreuve1795763582711 implements MigrationInterface {
    name = 'CreateEntrepotsControlesPiecesPreuve1795763582711'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "entrepots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "nom" character varying(150) NOT NULL, "libelle_lieu" character varying(255) NOT NULL, "latitude" double precision NOT NULL, "longitude" double precision NOT NULL, "nom_contact" character varying(150), "telephone_contact" character varying(50), "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a63ccce075c13782259b93ecfff" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots"  ("nom") `);
        await queryRunner.query(`CREATE TYPE "public"."type_source_piece_preuve_enum" AS ENUM('inventaire', 'transfert', 'distribution')`);
        await queryRunner.query(`CREATE TABLE "pieces_preuve" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type_source" "public"."type_source_piece_preuve_enum" NOT NULL, "url_fichier" text NOT NULL, "type_mime" character varying(120) NOT NULL, "controle_inventaire_id" uuid, "source_type" character varying(50), "source_id" uuid, "date_capture" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_bbb46f4dd153c52fe5e3284da49" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2e8fa22547806dda2530fad7a2" ON "pieces_preuve"  ("type_source") `);
        await queryRunner.query(`CREATE INDEX "IDX_029058a7522c6874e099736e57" ON "pieces_preuve"  ("controle_inventaire_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_e1958dafe4de1a0cd6a2762eb0" ON "pieces_preuve"  ("source_type", "source_id") `);
        await queryRunner.query(`CREATE TYPE "public"."score_risque_controle_enum" AS ENUM('vert', 'orange', 'rouge')`);
        await queryRunner.query(`CREATE TYPE "public"."statut_controle_inventaire_enum" AS ENUM('soumis', 'conforme', 'anomalie', 'resolu')`);
        await queryRunner.query(`CREATE TABLE "controles_inventaire" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type_controle" character varying(100) NOT NULL, "lieu_entrepot" character varying(255) NOT NULL, "nom_responsable" character varying(150) NOT NULL, "contact_responsable" character varying(100), "latitude" double precision, "longitude" double precision, "score_risque" "public"."score_risque_controle_enum" NOT NULL DEFAULT 'vert', "statut" "public"."statut_controle_inventaire_enum" NOT NULL DEFAULT 'soumis', "entrepot_id" uuid NOT NULL, "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5220ba114667ab960deac51d790" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_531c23054283bcca58d0b5fd61" ON "controles_inventaire"  ("type_controle") `);
        await queryRunner.query(`CREATE INDEX "IDX_2263a41effe23fa3971be415e7" ON "controles_inventaire"  ("score_risque") `);
        await queryRunner.query(`CREATE INDEX "IDX_f64ee4d03ac34ccb2fc26e6b05" ON "controles_inventaire"  ("statut") `);
        await queryRunner.query(`CREATE INDEX "IDX_ae8123d3c13b066f23a657f09b" ON "controles_inventaire"  ("entrepot_id") `);
        await queryRunner.query(`CREATE TABLE "controles_inventaire_produits" ("controle_inventaire_id" uuid NOT NULL, "produit_id" uuid NOT NULL, CONSTRAINT "PK_55c4f8eefe024ff17b3ea49c19e" PRIMARY KEY ("controle_inventaire_id", "produit_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_70d23401e8dc93deab630c681b" ON "controles_inventaire_produits"  ("controle_inventaire_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_6eb1e5ef8247918adf16808add" ON "controles_inventaire_produits"  ("produit_id") `);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" ADD CONSTRAINT "FK_029058a7522c6874e099736e572" FOREIGN KEY ("controle_inventaire_id") REFERENCES "controles_inventaire"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "controles_inventaire" ADD CONSTRAINT "FK_ae8123d3c13b066f23a657f09b6" FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "controles_inventaire_produits" ADD CONSTRAINT "FK_70d23401e8dc93deab630c681bd" FOREIGN KEY ("controle_inventaire_id") REFERENCES "controles_inventaire"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "controles_inventaire_produits" ADD CONSTRAINT "FK_6eb1e5ef8247918adf16808add6" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "controles_inventaire_produits" DROP CONSTRAINT "FK_6eb1e5ef8247918adf16808add6"`);
        await queryRunner.query(`ALTER TABLE "controles_inventaire_produits" DROP CONSTRAINT "FK_70d23401e8dc93deab630c681bd"`);
        await queryRunner.query(`ALTER TABLE "controles_inventaire" DROP CONSTRAINT "FK_ae8123d3c13b066f23a657f09b6"`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP CONSTRAINT "FK_029058a7522c6874e099736e572"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6eb1e5ef8247918adf16808add"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_70d23401e8dc93deab630c681b"`);
        await queryRunner.query(`DROP TABLE "controles_inventaire_produits"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ae8123d3c13b066f23a657f09b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f64ee4d03ac34ccb2fc26e6b05"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2263a41effe23fa3971be415e7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_531c23054283bcca58d0b5fd61"`);
        await queryRunner.query(`DROP TABLE "controles_inventaire"`);
        await queryRunner.query(`DROP TYPE "public"."statut_controle_inventaire_enum"`);
        await queryRunner.query(`DROP TYPE "public"."score_risque_controle_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e1958dafe4de1a0cd6a2762eb0"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_029058a7522c6874e099736e57"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2e8fa22547806dda2530fad7a2"`);
        await queryRunner.query(`DROP TABLE "pieces_preuve"`);
        await queryRunner.query(`DROP TYPE "public"."type_source_piece_preuve_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`DROP TABLE "entrepots"`);
    }

}
