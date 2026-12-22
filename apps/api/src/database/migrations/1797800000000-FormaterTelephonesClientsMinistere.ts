import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Met au format malgache « 03X XX XXX XX » (ou fixe « 020 XX XXX XX ») les
 * contacts déjà enregistrés des clients ministère : `phone` et
 * `contact_responsable` de l'organisation, `phoneNumber` de ses comptes.
 * Seuls les numéros reconnus sont réécrits (avec ou sans indicatif +261, ou
 * sans le zéro initial perdu par Excel) ; les autres restent tels quels et
 * sont signalés dans les anomalies par l'application.
 *
 * Irréversible par nature (le format d'origine n'est pas conservé) : `down`
 * ne fait rien.
 */
export class FormaterTelephonesClientsMinistere1797800000000 implements MigrationInterface {
  name = 'FormaterTelephonesClientsMinistere1797800000000';

  /** UPDATE de `table.colonne` pour les lignes retenues par `filtre`. */
  private static sqlFormat(
    table: string,
    colonne: string,
    filtre: string,
  ): string {
    return `
      WITH brut AS (
        SELECT id, REGEXP_REPLACE(${colonne}, '\\D', '', 'g') AS d
          FROM ${table}
         WHERE NULLIF(TRIM(${colonne}), '') IS NOT NULL
           AND ${filtre}
      ), nat AS (
        SELECT id,
               CASE
                 WHEN d LIKE '00261%' THEN SUBSTRING(d FROM 6)
                 WHEN d LIKE '261%' AND LENGTH(d) = 12 THEN SUBSTRING(d FROM 4)
                 ELSE d
               END AS d
          FROM brut
      ), complet AS (
        SELECT id,
               CASE WHEN LENGTH(d) = 9 AND d ~ '^[23]' THEN '0' || d ELSE d END AS c
          FROM nat
      )
      UPDATE ${table} t
         SET ${colonne} = SUBSTRING(c FROM 1 FOR 3) || ' ' || SUBSTRING(c FROM 4 FOR 2) || ' '
                       || SUBSTRING(c FROM 6 FOR 3) || ' ' || SUBSTRING(c FROM 9 FOR 2)
        FROM complet
       WHERE t.id = complet.id
         AND complet.c ~ '^0(3[0-9]|20)[0-9]{7}$'`;
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ministeres = `type = 'MINISTERE'`;
    const comptesMinisteres = `"organizationId" IN (SELECT id FROM organizations WHERE type = 'MINISTERE')`;
    const M = FormaterTelephonesClientsMinistere1797800000000;
    await queryRunner.query(M.sqlFormat('organizations', 'phone', ministeres));
    await queryRunner.query(
      M.sqlFormat('organizations', 'contact_responsable', ministeres),
    );
    await queryRunner.query(
      M.sqlFormat('users', '"phoneNumber"', comptesMinisteres),
    );
  }

  public async down(): Promise<void> {
    // Pas de retour arrière : le format d'origine n'est pas conservé.
  }
}
