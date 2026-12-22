import { MigrationInterface, QueryRunner } from 'typeorm';

export class FranciserStatutsEtMoyensPaiement1796820000000
  implements MigrationInterface
{
  name = 'FranciserStatutsEtMoyensPaiement1796820000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "statut_garantie_enum" RENAME VALUE 'active' TO 'actif'`,
    );
    await queryRunner.query(
      `ALTER TABLE "garanties" ALTER COLUMN "statut" SET DEFAULT 'actif'`,
    );

    await queryRunner.query(
      `ALTER TYPE "statut_abonnement_enum" RENAME VALUE 'expire' TO 'expiree'`,
    );
    await queryRunner.query(
      `ALTER TABLE "abonnements" ALTER COLUMN "statut" SET DEFAULT 'actif'`,
    );

    await queryRunner.query(
      `ALTER TYPE "moyen_paiement_vente_enum" RENAME VALUE 'MOBILE_MONEY' TO 'ARGENT_MOBILE'`,
    );

    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "status" SET DEFAULT 'ACTIF'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'`,
    );

    await queryRunner.query(
      `ALTER TYPE "moyen_paiement_vente_enum" RENAME VALUE 'ARGENT_MOBILE' TO 'MOBILE_MONEY'`,
    );

    await queryRunner.query(
      `ALTER TABLE "abonnements" ALTER COLUMN "statut" SET DEFAULT 'actif'`,
    );
    await queryRunner.query(
      `ALTER TYPE "statut_abonnement_enum" RENAME VALUE 'expiree' TO 'expire'`,
    );

    await queryRunner.query(
      `ALTER TABLE "garanties" ALTER COLUMN "statut" SET DEFAULT 'active'`,
    );
    await queryRunner.query(
      `ALTER TYPE "statut_garantie_enum" RENAME VALUE 'actif' TO 'active'`,
    );
  }
}
