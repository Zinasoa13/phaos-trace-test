import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Met au format malgache « 03X XX XXX XX » les numéros de téléphone déjà
 * enregistrés pour les ménages (colonnes `laharana_telefaonina` et
 * `telephone`). Seuls les numéros reconnus sont réécrits (mobiles 03X et fixes
 * 020, avec ou sans indicatif +261, ou sans le
 * zéro initial perdu par Excel) ; les autres restent tels quels et sont
 * signalés dans les anomalies par l'application.
 *
 * Irréversible par nature (le format d'origine n'est pas conservé) : `down`
 * ne fait rien.
 */
export class FormaterTelephonesMenages1797700000000 implements MigrationInterface {
  name = 'FormaterTelephonesMenages1797700000000';

  private static sqlFormat(colonne: string): string {
    // c = chiffres nationaux (10 chiffres commençant par 0 si possible).
    return `
      WITH brut AS (
        SELECT id, REGEXP_REPLACE(${colonne}, '\\D', '', 'g') AS d
          FROM beneficiaires
         WHERE NULLIF(TRIM(${colonne}), '') IS NOT NULL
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
      UPDATE beneficiaires b
         SET ${colonne} = SUBSTRING(c FROM 1 FOR 3) || ' ' || SUBSTRING(c FROM 4 FOR 2) || ' '
                       || SUBSTRING(c FROM 6 FOR 3) || ' ' || SUBSTRING(c FROM 9 FOR 2)
        FROM complet
       WHERE b.id = complet.id
         AND complet.c ~ '^0(3[0-9]|20)[0-9]{7}$'`;
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(FormaterTelephonesMenages1797700000000.sqlFormat('laharana_telefaonina'));
    await queryRunner.query(FormaterTelephonesMenages1797700000000.sqlFormat('telephone'));
  }

  public async down(): Promise<void> {
    // Pas de retour arrière : le format d'origine n'est pas conservé.
  }
}
