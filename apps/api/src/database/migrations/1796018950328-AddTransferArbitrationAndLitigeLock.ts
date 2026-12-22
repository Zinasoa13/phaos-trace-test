import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTransferArbitrationAndLitigeLock1796018950328 implements MigrationInterface {
    name = 'AddTransferArbitrationAndLitigeLock1796018950328'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "stock_disponible"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "unites_en_transit"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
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
        await queryRunner.query(`ALTER TABLE "transferts" ADD "proces_verbal_regularisation" text`);
        await queryRunner.query(`ALTER TABLE "produits" ADD "en_litige_transfert" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "produits" ADD "motif_litige_transfert" text`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(150) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TYPE "public"."statut_stock_enum" ADD VALUE 'bloque'`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots"  ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots"  ("code") `);
        await queryRunner.query(`CREATE INDEX "IDX_1a4e00f21ab40a001890f73567" ON "produits"  ("en_litige_transfert") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_1a4e00f21ab40a001890f73567"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`CREATE TYPE "public"."statut_stock_enum_old" AS ENUM('en_attente', 'en_stock', 'en_transit', 'distribue', 'reforme')`);
        await queryRunner.query(`ALTER TABLE "produits" ALTER COLUMN "statut_stock" TYPE "public"."statut_stock_enum_old" USING "statut_stock"::"text"::"public"."statut_stock_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."statut_stock_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."statut_stock_enum_old" RENAME TO "statut_stock_enum"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(150) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN "motif_litige_transfert"`);
        await queryRunner.query(`ALTER TABLE "produits" DROP COLUMN "en_litige_transfert"`);
        await queryRunner.query(`ALTER TABLE "transferts" DROP COLUMN "proces_verbal_regularisation"`);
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
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "unites_en_transit" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "stock_disponible" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots" USING btree ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots" USING btree ("code") `);
    }

}
