import { MigrationInterface, QueryRunner } from "typeorm";

export class NormalizeMenagesSexe1796890000000 implements MigrationInterface {
    name = 'NormalizeMenagesSexe1796890000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            UPDATE "beneficiaires"
            SET
                "sexe" = CASE
                    WHEN UPPER(REGEXP_REPLACE(TRIM(COALESCE("sexe", "lahy_vavy", '')), '\\s+', ' ', 'g'))
                        IN ('♀', 'VAVY', 'V', 'V.', 'FEMME', 'FEMMES', 'FEMININ', 'FÉMININ', 'F', 'F.', 'FEMALE')
                        THEN '♀'
                    WHEN UPPER(REGEXP_REPLACE(TRIM(COALESCE("sexe", "lahy_vavy", '')), '\\s+', ' ', 'g'))
                        IN ('♂', 'LAHY', 'L', 'L.', 'HOMME', 'HOMMES', 'MASCULIN', 'H', 'H.', 'M', 'M.', 'MALE')
                        THEN '♂'
                    ELSE "sexe"
                END,
                "lahy_vavy" = CASE
                    WHEN UPPER(REGEXP_REPLACE(TRIM(COALESCE("lahy_vavy", "sexe", '')), '\\s+', ' ', 'g'))
                        IN ('♀', 'VAVY', 'V', 'V.', 'FEMME', 'FEMMES', 'FEMININ', 'FÉMININ', 'F', 'F.', 'FEMALE')
                        THEN '♀'
                    WHEN UPPER(REGEXP_REPLACE(TRIM(COALESCE("lahy_vavy", "sexe", '')), '\\s+', ' ', 'g'))
                        IN ('♂', 'LAHY', 'L', 'L.', 'HOMME', 'HOMMES', 'MASCULIN', 'H', 'H.', 'M', 'M.', 'MALE')
                        THEN '♂'
                    ELSE "lahy_vavy"
                END
            WHERE "sexe" IS NOT NULL OR "lahy_vavy" IS NOT NULL
        `);
    }

    public async down(): Promise<void> {
        // Normalisation idempotente des valeurs de sexe en base : pas de retour arrière destructif.
    }
}
