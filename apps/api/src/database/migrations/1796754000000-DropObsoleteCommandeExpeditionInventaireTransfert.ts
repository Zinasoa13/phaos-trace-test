import { MigrationInterface, QueryRunner } from "typeorm";

export class DropObsoleteCommandeExpeditionInventaireTransfert1796754000000 implements MigrationInterface {
    name = 'DropObsoleteCommandeExpeditionInventaireTransfert1796754000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Supprimer les contraintes FK restantes vers les tables obsolètes
        await queryRunner.query(`
            DO $$
            DECLARE
                r RECORD;
            BEGIN
                FOR r IN (
                    SELECT tc.table_schema, tc.table_name, tc.constraint_name
                    FROM information_schema.table_constraints tc
                    JOIN information_schema.constraint_column_usage ccu
                      ON tc.constraint_name = ccu.constraint_name
                     AND tc.table_schema = ccu.table_schema
                    WHERE tc.constraint_type = 'FOREIGN KEY'
                      AND ccu.table_name IN (
                        'commandes',
                        'commande_produits',
                        'expeditions',
                        'expedition_produits',
                        'controles_inventaire',
                        'controle_inventaire_produits',
                        'controles_inventaire_produits',
                        'transferts',
                        'transfert_produits',
                        'transfert_produits_recus'
                      )
                ) LOOP
                    EXECUTE format(
                        'ALTER TABLE %I.%I DROP CONSTRAINT IF EXISTS %I',
                        r.table_schema,
                        r.table_name,
                        r.constraint_name
                    );
                END LOOP;
            END $$;
        `);

        // Supprimer les tables obsolètes (commande, expédition, inventaire, transfert)
        await queryRunner.query(`DROP TABLE IF EXISTS "commande_produits" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "expedition_produits" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "expeditions" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "commandes" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "controle_inventaire_produits" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "controles_inventaire_produits" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "controles_inventaire" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "transfert_produits_recus" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "transfert_produits" CASCADE`);
        await queryRunner.query(`DROP TABLE IF EXISTS "transferts" CASCADE`);

        // Supprimer les types enum obsolètes si présents
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_commande_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."etape_expedition_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_expedition_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."score_risque_controle_enum"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."statut_controle_inventaire_enum"`);
    }

    public async down(_queryRunner: QueryRunner): Promise<void> {
        // Migration de nettoyage irréversible des tables obsolètes
    }
}
