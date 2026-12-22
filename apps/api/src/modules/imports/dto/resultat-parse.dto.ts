import { ProduitParseDto } from './produit-parse.dto';
import { ErreurParseDto } from './erreur-parse.dto';

/**
 * DTO global retourné par ExcelParserService.mapperColonnes().
 * Agrège les lignes valides et les lignes en erreur issues du parsing.
 */
export class ResultatParseDto {
  /** Lignes correctement parsées et normalisées, prêtes pour l'insertion */
  produits!: ProduitParseDto[];

  /** Lignes rejetées avec le détail des erreurs par champ */
  erreurs!: ErreurParseDto[];

  /** Nombre total de lignes de données trouvées dans le classeur (hors en-tête) */
  total_lignes!: number;

  /** Nombre de lignes valides */
  lignes_valides!: number;

  /** Nombre de lignes invalides / rejetées */
  lignes_invalides!: number;
}
