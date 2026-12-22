import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBonLivraisonAndDraftDeductionToExpedition1796194587604 implements MigrationInterface {
    name = 'AddBonLivraisonAndDraftDeductionToExpedition1796194587604'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "stock_disponible"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "unites_en_transit"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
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
        await queryRunner.query(`ALTER TABLE "expeditions" ADD "bon_livraison_ref" character varying(120)`);
        await queryRunner.query(`ALTER TABLE "expeditions" ADD "bon_livraison_url" text`);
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
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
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
        await queryRunner.query(`ALTER TABLE "expeditions" DROP COLUMN "bon_livraison_url"`);
        await queryRunner.query(`ALTER TABLE "expeditions" DROP COLUMN "bon_livraison_ref"`);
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
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "unites_en_transit" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "stock_disponible" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots" USING btree ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots" USING btree ("code") `);
    }

}
