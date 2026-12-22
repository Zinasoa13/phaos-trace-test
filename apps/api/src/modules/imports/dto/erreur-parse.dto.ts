/**
 * DTO décrivant une ligne rejetée lors du parsing Excel.
 * Chaque instance correspond à une ligne incomplète, mal typée ou invalide.
 */
export class ErreurParseDto {
  /** Numéro de ligne d'origine dans le classeur (1-based, en-tête exclus) */
  numero_ligne!: number;

  /**
   * Données brutes de la ligne, telles qu'elles ont été lues dans le classeur.
   * Les clés sont les noms de colonnes normalisés.
   */
  donnees_brutes!: Record<string, unknown>;

  /**
   * Liste des erreurs de validation détectées sur cette ligne.
   * Chaque entrée décrit un champ manquant, mal typé ou invalide.
   */
  erreurs!: string[];
}
