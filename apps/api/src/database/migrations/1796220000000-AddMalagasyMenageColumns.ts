import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tâche 1.3 — Colonnes malagasy des ménages/bénéficiaires.
 *
 * Ajoute sans perte de données les colonnes issues des fichiers Excel
 * ([PHAOS][FOYER AMELIORE]...XLSX) : Faritra, Distrika, Kaominina, Fokontany,
 * N°, Numéro de série, Anarana sy Fanampin'ny Loham-pianakaviana, Lahy/Vavy,
 * Asa fanao, Laharan'ny karapanondro, Laharana telefaonina, Adiresy mazava,
 * Isan'ny ao an-trano, Lehibe, Ankizy, Sonia.
 *
 * Les index et contraintes garantissent l'unicité des numéros de série
 * renseignés et l'intégrité des comptages du ménage.
 */
export class AddMalagasyMenageColumns1796220000000
  implements MigrationInterface
{
  name = 'AddMalagasyMenageColumns1796220000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Colonnes malagasy (toutes nullables pour ne pas perdre les lignes existantes)
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "faritra" character varying(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "distrika" character varying(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "kaominina" character varying(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "fokontany" character varying(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "numero_ordre" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "numero_serie" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "anarana_sy_fanampiny_loham_pianakaviana" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "lahy_vavy" character varying(30)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "asa_fanao" character varying(150)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "laharan_ny_karapanondro" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "laharana_telefaonina" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "adiresy_mazava" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "isan_ny_ao_an_trano" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "lehibe" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "ankizy" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD "sonia" text`,
    );

    // 2. Index de recherche / dédoublonnage
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_faritra" ON "beneficiaires" ("faritra")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_distrika" ON "beneficiaires" ("distrika")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_kaominina" ON "beneficiaires" ("kaominina")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_fokontany" ON "beneficiaires" ("fokontany")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_numero_ordre" ON "beneficiaires" ("numero_ordre")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_anarana" ON "beneficiaires" ("anarana_sy_fanampiny_loham_pianakaviana")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_asa_fanao" ON "beneficiaires" ("asa_fanao")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_cin_malagasy" ON "beneficiaires" ("laharan_ny_karapanondro")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_telephone_malagasy" ON "beneficiaires" ("laharana_telefaonina")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_beneficiaires_localisation" ON "beneficiaires" ("faritra", "distrika", "kaominina", "fokontany")`,
    );

    // 3. Contrainte d'unicité des numéros de série renseignés (les valeurs NULL
    //    restent autorisées et multiples pour les ménages sans numéro de série).
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_beneficiaires_numero_serie" ON "beneficiaires" ("numero_serie") WHERE "numero_serie" IS NOT NULL`,
    );

    // 4. Contraintes d'intégrité sur les comptages du ménage.
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD CONSTRAINT "CHK_beneficiaires_isan_ny_ao_an_trano" CHECK ("isan_ny_ao_an_trano" IS NULL OR "isan_ny_ao_an_trano" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD CONSTRAINT "CHK_beneficiaires_lehibe" CHECK ("lehibe" IS NULL OR "lehibe" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" ADD CONSTRAINT "CHK_beneficiaires_ankizy" CHECK ("ankizy" IS NULL OR "ankizy" >= 0)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP CONSTRAINT "CHK_beneficiaires_ankizy"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP CONSTRAINT "CHK_beneficiaires_lehibe"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP CONSTRAINT "CHK_beneficiaires_isan_ny_ao_an_trano"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_beneficiaires_numero_serie"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_localisation"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_telephone_malagasy"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_cin_malagasy"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_beneficiaires_asa_fanao"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_anarana"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_numero_ordre"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_fokontany"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_kaominina"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_distrika"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_beneficiaires_faritra"`,
    );

    await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN "sonia"`);
    await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN "ankizy"`);
    await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN "lehibe"`);
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "isan_ny_ao_an_trano"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "adiresy_mazava"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "laharana_telefaonina"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "laharan_ny_karapanondro"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "asa_fanao"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "lahy_vavy"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "anarana_sy_fanampiny_loham_pianakaviana"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "numero_serie"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "numero_ordre"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "fokontany"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "kaominina"`,
    );
    await queryRunner.query(
      `ALTER TABLE "beneficiaires" DROP COLUMN "distrika"`,
    );
    await queryRunner.query(`ALTER TABLE "beneficiaires" DROP COLUMN "faritra"`);
  }
}
