import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProjetsTable1796280474008 implements MigrationInterface {
    name = 'CreateProjetsTable1796280474008'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_d94bf32fd58ef363d609d8b82a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a5f7c4e6764d8bd1b095674fda"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP CONSTRAINT "CHK_beneficiaires_isan_ny_ao_an_trano"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP CONSTRAINT "CHK_beneficiaires_lehibe"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" DROP CONSTRAINT "CHK_beneficiaires_ankizy"`);
        await queryRunner.query(`CREATE TABLE "projets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "titre" character varying(200) NOT NULL, "description" text, "regions" jsonb NOT NULL DEFAULT '[]', "ministere_id" uuid, "nom_ministere" character varying(150), "bailleur_id" uuid, "nom_bailleur" character varying(150), "distribution_id" uuid, "date_distribution_prevue" TIMESTAMP WITH TIME ZONE, "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_ad7c3b2fd59cc88ffa87968e9e1" PRIMARY KEY ("id"))`);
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
        await queryRunner.query(`ALTER TABLE "projets" ADD CONSTRAINT "FK_b58890b46f6750611bdd6d5555f" FOREIGN KEY ("ministere_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "projets" ADD CONSTRAINT "FK_362ff7a86f4166c53ffa939c4f4" FOREIGN KEY ("bailleur_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "projets" ADD CONSTRAINT "FK_0f1a425aae49613089170138d53" FOREIGN KEY ("distribution_id") REFERENCES "distributions"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "projets" DROP CONSTRAINT "FK_0f1a425aae49613089170138d53"`);
        await queryRunner.query(`ALTER TABLE "projets" DROP CONSTRAINT "FK_362ff7a86f4166c53ffa939c4f4"`);
        await queryRunner.query(`ALTER TABLE "projets" DROP CONSTRAINT "FK_b58890b46f6750611bdd6d5555f"`);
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
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "code" character varying(100) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD CONSTRAINT "UQ_d94bf32fd58ef363d609d8b82ac" UNIQUE ("code")`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "unites_en_transit" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "stock_disponible" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`DROP TABLE "projets"`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD CONSTRAINT "CHK_beneficiaires_ankizy" CHECK (((ankizy IS NULL) OR (ankizy >= 0)))`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD CONSTRAINT "CHK_beneficiaires_lehibe" CHECK (((lehibe IS NULL) OR (lehibe >= 0)))`);
        await queryRunner.query(`ALTER TABLE "beneficiaires" ADD CONSTRAINT "CHK_beneficiaires_isan_ny_ao_an_trano" CHECK (((isan_ny_ao_an_trano IS NULL) OR (isan_ny_ao_an_trano >= 0)))`);
        await queryRunner.query(`CREATE INDEX "IDX_a5f7c4e6764d8bd1b095674fda" ON "entrepots" USING btree ("nom") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d94bf32fd58ef363d609d8b82a" ON "entrepots" USING btree ("code") `);
    }

}
