import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTransfertReceptionFields1795867962413 implements MigrationInterface {
    name = 'AddTransfertReceptionFields1795867962413'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`CREATE TABLE "transfert_produits_recus" ("transfert_id" uuid NOT NULL, "produit_id" uuid NOT NULL, CONSTRAINT "PK_26feb64aee57268798fe57ab495" PRIMARY KEY ("transfert_id", "produit_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_cab9ce7000df10c86ecfa51151" ON "transfert_produits_recus"  ("transfert_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_67c4dd4215e49815166f31f5a6" ON "transfert_produits_recus"  ("produit_id") `);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "telephone_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "libelle_lieu"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "libelle_lieu" character varying(255) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom_contact" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "telephone_contact" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "transferts" ADD "photos_dechargement" jsonb DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "transferts" ADD "produits_recus_ids" jsonb DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(150) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transferts" ALTER COLUMN "photos_chargement" DROP NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots"  ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots"  ("code") `);
        await queryRunner.query(`ALTER TABLE "transfert_produits_recus" ADD CONSTRAINT "FK_cab9ce7000df10c86ecfa511513" FOREIGN KEY ("transfert_id") REFERENCES "transferts"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "transfert_produits_recus" ADD CONSTRAINT "FK_67c4dd4215e49815166f31f5a64" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transfert_produits_recus" DROP CONSTRAINT "FK_67c4dd4215e49815166f31f5a64"`);
        await queryRunner.query(`ALTER TABLE "transfert_produits_recus" DROP CONSTRAINT "FK_cab9ce7000df10c86ecfa511513"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`ALTER TABLE "transferts" ALTER COLUMN "photos_chargement" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(150) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom" character varying(200) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "transferts" DROP COLUMN "produits_recus_ids"`);
        await queryRunner.query(`ALTER TABLE "transferts" DROP COLUMN "photos_dechargement"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "code"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "telephone_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "libelle_lieu"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom_contact" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "libelle_lieu" character varying(255) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "telephone_contact" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`DROP INDEX "public"."IDX_67c4dd4215e49815166f31f5a6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cab9ce7000df10c86ecfa51151"`);
        await queryRunner.query(`DROP TABLE "transfert_produits_recus"`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots" USING btree ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots" USING btree ("code") `);
    }

}
