import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateTransfertAndTransitColumns1795863660658 implements MigrationInterface {
    name = 'CreateTransfertAndTransitColumns1795863660658'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP CONSTRAINT "FK_pieces_preuve_distribution"`);
        await queryRunner.query(`ALTER TABLE "distributions" DROP CONSTRAINT "FK_distributions_produit"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_produits_id_produit"`);
        await queryRunner.query(`CREATE TYPE "public"."statut_transfert_enum" AS ENUM('initie', 'en_transit', 'reception_brouillon', 'valide', 'bloque', 'anomalie')`);
        await queryRunner.query(`CREATE TABLE "transferts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "entrepot_source_id" uuid NOT NULL, "entrepot_destination_id" uuid NOT NULL, "statut" "public"."statut_transfert_enum" NOT NULL DEFAULT 'initie', "quantite_expediee" integer NOT NULL DEFAULT '0', "quantite_recue" integer NOT NULL DEFAULT '0', "quantite_brouillon_deduction" integer NOT NULL DEFAULT '0', "latitude_expedition" double precision, "longitude_expedition" double precision, "date_expedition" TIMESTAMP WITH TIME ZONE, "latitude_reception" double precision, "longitude_reception" double precision, "date_reception" TIMESTAMP WITH TIME ZONE, "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_fa3301f63f729923ddc2fa3dc6d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_e02b565745171e931bfa2c8f7c" ON "transferts"  ("entrepot_source_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_07f516670ab131631039b75a36" ON "transferts"  ("entrepot_destination_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b10a5967ae0a6fe0a704584412" ON "transferts"  ("statut") `);
        await queryRunner.query(`CREATE TABLE "transfert_produits" ("transfert_id" uuid NOT NULL, "produit_id" uuid NOT NULL, CONSTRAINT "PK_4a4c9a1c01219bb8bd3d9f95174" PRIMARY KEY ("transfert_id", "produit_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_913b5765aac146567a8f247071" ON "transfert_produits"  ("transfert_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_40df2fa8a9bda16ea10b84970d" ON "transfert_produits"  ("produit_id") `);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "libelle_lieu"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "telephone_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "libelle_lieu" character varying(255) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom_contact" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "telephone_contact" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "adresse" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "region" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "district" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "commune" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "est_actif" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" DROP NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_c4ba5083a75907abbd62bf71c4" ON "produits"  ("id_produit") `);
        await queryRunner.query(`ALTER TABLE "transferts" ADD CONSTRAINT "FK_e02b565745171e931bfa2c8f7cb" FOREIGN KEY ("entrepot_source_id") REFERENCES "entrepots"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transferts" ADD CONSTRAINT "FK_07f516670ab131631039b75a36f" FOREIGN KEY ("entrepot_destination_id") REFERENCES "entrepots"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" ADD CONSTRAINT "FK_97613a82acfaceeb5734a166df6" FOREIGN KEY ("distribution_id") REFERENCES "distributions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "distributions" ADD CONSTRAINT "FK_3413be30f8d110ff8b140736765" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transfert_produits" ADD CONSTRAINT "FK_913b5765aac146567a8f247071c" FOREIGN KEY ("transfert_id") REFERENCES "transferts"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "transfert_produits" ADD CONSTRAINT "FK_40df2fa8a9bda16ea10b84970d4" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "transfert_produits" DROP CONSTRAINT "FK_40df2fa8a9bda16ea10b84970d4"`);
        await queryRunner.query(`ALTER TABLE "transfert_produits" DROP CONSTRAINT "FK_913b5765aac146567a8f247071c"`);
        await queryRunner.query(`ALTER TABLE "distributions" DROP CONSTRAINT "FK_3413be30f8d110ff8b140736765"`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" DROP CONSTRAINT "FK_97613a82acfaceeb5734a166df6"`);
        await queryRunner.query(`ALTER TABLE "transferts" DROP CONSTRAINT "FK_07f516670ab131631039b75a36f"`);
        await queryRunner.query(`ALTER TABLE "transferts" DROP CONSTRAINT "FK_e02b565745171e931bfa2c8f7cb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c4ba5083a75907abbd62bf71c4"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "longitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" ALTER COLUMN "latitude" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "est_actif"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "commune"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "district"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "region"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "adresse"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "telephone_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "nom_contact"`);
        await queryRunner.query(`ALTER TABLE "entrepots" DROP COLUMN "libelle_lieu"`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "telephone_contact" character varying(50)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "nom_contact" character varying(150)`);
        await queryRunner.query(`ALTER TABLE "entrepots" ADD "libelle_lieu" character varying(255) NOT NULL`);
        await queryRunner.query(`DROP INDEX "public"."IDX_40df2fa8a9bda16ea10b84970d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_913b5765aac146567a8f247071"`);
        await queryRunner.query(`DROP TABLE "transfert_produits"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b10a5967ae0a6fe0a704584412"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_07f516670ab131631039b75a36"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e02b565745171e931bfa2c8f7c"`);
        await queryRunner.query(`DROP TABLE "transferts"`);
        await queryRunner.query(`DROP TYPE "public"."statut_transfert_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_produits_id_produit" ON "produits" USING btree ("id_produit") `);
        await queryRunner.query(`ALTER TABLE "distributions" ADD CONSTRAINT "FK_distributions_produit" FOREIGN KEY ("produit_id") REFERENCES "produits"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "pieces_preuve" ADD CONSTRAINT "FK_pieces_preuve_distribution" FOREIGN KEY ("distribution_id") REFERENCES "distributions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
