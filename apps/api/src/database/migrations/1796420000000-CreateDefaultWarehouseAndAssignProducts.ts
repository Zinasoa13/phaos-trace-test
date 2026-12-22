import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  ENTREPOT_DEFAUT_CODE,
  ENTREPOT_DEFAUT_ID,
} from '../../modules/entrepots/entities/entrepot.entity';

export class CreateDefaultWarehouseAndAssignProducts1796420000000
  implements MigrationInterface
{
  name = 'CreateDefaultWarehouseAndAssignProducts1796420000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dolibarrWarehouseId = (
      process.env.DOLIBARR_WAREHOUSE_ID ?? ''
    ).trim();
    if (!/^[1-9]\d*$/.test(dolibarrWarehouseId)) {
      throw new Error(
        'Configurez DOLIBARR_WAREHOUSE_ID avec un identifiant numérique valide avant cette migration.',
      );
    }

    await queryRunner.query(
      `ALTER TABLE "entrepots" ADD "is_default" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" ADD "dolibarr_warehouse_id" character varying(50)`,
    );

    await queryRunner.query(
      `INSERT INTO "entrepots" ("id", "code", "nom", "libelle_lieu", "latitude", "longitude", "stock_disponible", "unites_en_transit", "est_actif", "is_default", "dolibarr_warehouse_id")
       VALUES ($1, $2, 'Entrepôt par défaut', 'Entrepôt système par défaut', 0, 0, 0, 0, true, true, $3)
       ON CONFLICT ("code") DO UPDATE
       SET "is_default" = true, "dolibarr_warehouse_id" = EXCLUDED."dolibarr_warehouse_id"`,
      [ENTREPOT_DEFAUT_ID, ENTREPOT_DEFAUT_CODE, dolibarrWarehouseId],
    );

    const entrepotParDefaut = await queryRunner.query(
      `SELECT "id" FROM "entrepots" WHERE "code" = $1`,
      [ENTREPOT_DEFAUT_CODE],
    );
    if (entrepotParDefaut[0]?.id !== ENTREPOT_DEFAUT_ID) {
      throw new Error(
        `Le code ${ENTREPOT_DEFAUT_CODE} existe déjà avec un identifiant différent de l’identifiant système fixe.`,
      );
    }

    await queryRunner.query(
      `ALTER TABLE "entrepots" ADD CONSTRAINT "CHK_entrepot_default_dolibarr_id"
       CHECK (NOT "is_default" OR "dolibarr_warehouse_id" IS NOT NULL)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_entrepots_single_default"
       ON "entrepots" ("is_default") WHERE "is_default" = true`,
    );

    await queryRunner.query(
      `CREATE FUNCTION "protect_default_warehouse"() RETURNS trigger AS $$
       BEGIN
         IF TG_OP = 'DELETE' AND OLD."is_default" THEN
           RAISE EXCEPTION 'L’entrepôt par défaut ne peut pas être supprimé.';
         END IF;
         IF TG_OP = 'UPDATE' AND OLD."is_default"
            AND (NOT NEW."is_default" OR NEW."code" <> 'ENTREPOT_DEFAUT'
                 OR NEW."id" <> OLD."id"
                 OR NEW."dolibarr_warehouse_id" <> OLD."dolibarr_warehouse_id") THEN
           RAISE EXCEPTION 'L’identité et le statut par défaut de cet entrepôt sont immuables.';
         END IF;
         IF TG_OP = 'DELETE' THEN
           RETURN OLD;
         END IF;
         RETURN NEW;
       END;
       $$ LANGUAGE plpgsql`,
    );
    await queryRunner.query(
      `CREATE TRIGGER "TRG_protect_default_warehouse"
       BEFORE UPDATE OR DELETE ON "entrepots"
       FOR EACH ROW EXECUTE FUNCTION "protect_default_warehouse"()`,
    );

    await queryRunner.query(
      `UPDATE "produits" SET "entrepot_id" = $1 WHERE "entrepot_id" IS NULL`,
      [ENTREPOT_DEFAUT_ID],
    );
    await queryRunner.query(
      `UPDATE "entrepots"
       SET "stock_disponible" = COALESCE((
         SELECT SUM(GREATEST(COALESCE("produits"."unites", 1), 0))
         FROM "produits"
         WHERE "produits"."entrepot_id" = $1
           AND "produits"."statut_stock" = 'en_stock'
       ), 0)
       WHERE "id" = $1`,
      [ENTREPOT_DEFAUT_ID],
    );

    await queryRunner.query(
      `ALTER TABLE "produits" ALTER COLUMN "entrepot_id" SET DEFAULT '${ENTREPOT_DEFAUT_ID}'`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ALTER COLUMN "entrepot_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" DROP CONSTRAINT "FK_c5c43e8b60710532a63d0c435c3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ADD CONSTRAINT "FK_produits_entrepot_required"
       FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id")
       ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "produits" DROP CONSTRAINT "FK_produits_entrepot_required"`,
    );
    await queryRunner.query(
      `UPDATE "produits" SET "entrepot_id" = NULL WHERE "entrepot_id" = $1`,
      [ENTREPOT_DEFAUT_ID],
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ALTER COLUMN "entrepot_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ALTER COLUMN "entrepot_id" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "produits" ADD CONSTRAINT "FK_c5c43e8b60710532a63d0c435c3"
       FOREIGN KEY ("entrepot_id") REFERENCES "entrepots"("id")
       ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `DROP TRIGGER "TRG_protect_default_warehouse" ON "entrepots"`,
    );
    await queryRunner.query(`DROP FUNCTION "protect_default_warehouse"()`);
    await queryRunner.query(
      `DELETE FROM "entrepots" WHERE "id" = $1`,
      [ENTREPOT_DEFAUT_ID],
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_entrepots_single_default"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" DROP CONSTRAINT "CHK_entrepot_default_dolibarr_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" DROP COLUMN "dolibarr_warehouse_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrepots" DROP COLUMN "is_default"`,
    );
  }
}
