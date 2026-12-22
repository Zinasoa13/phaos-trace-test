import type { ElementDonneesManquantes } from '../../alertes/donnees-manquantes-import';
import { StatutAchatMenage } from '../../beneficiaires/entities/beneficiaire.entity';
import { ErreurParseDto } from './erreur-parse.dto';

/**
 * Ligne de ménage normalisée à partir d'un fichier Excel malagasy
 * ([PHAOS][FOYER AMELIORE]...).
 *
 * Les champs malagasy sont conservés tels quels pour la persistance PostgreSQL,
 * tandis que les champs français (`nom_chef_menage`, `region`, `district`, ...)
 * sont destinés à la restitution API et à l'affichage Web.
 */
export class MenageParseDto {
  /** Numéro de ligne global (toutes feuilles confondues, hors en-têtes). */
  ligne!: number;

  /** Nom de la feuille Excel d'origine. */
  feuille?: string;

  // --- Champs malagasy (persistés en base) ---
  numero_ordre?: string;
  numero_serie?: string;
  faritra?: string;
  distrika?: string;
  kaominina?: string;
  fokontany?: string;
  anarana_sy_fanampiny_loham_pianakaviana?: string;
  lahy_vavy?: string;
  asa_fanao?: string;
  /** Type de foyer (fatana) : colonne « Type de foyer(s) » du fichier. */
  type_foyer?: string;
  laharan_ny_karapanondro?: string;
  laharana_telefaonina?: string;
  adiresy_mazava?: string;
  isan_ny_ao_an_trano?: number | null;
  lehibe?: number | null;
  ankizy?: number | null;
  sonia?: string;

  // --- Restitution structurée en français (API / Web) ---
  nom!: string;
  nom_chef_menage!: string;
  entreprise!: string;
  telephone?: string;
  village?: string;
  commune?: string;
  district?: string;
  region?: string;
  menage?: string;
  sexe?: string;
  situation_professionnelle?: string;
  cin?: string;
  adresse?: string;
  nombre_personnes?: number | null;
  nombre_adultes?: number | null;
  nombre_enfants?: number | null;
  observations?: string;
  achat_validee!: boolean;
  statut_achat!: StatutAchatMenage;
  statut_achat_libelle!: string;
}

/** Détail du traitement d'une feuille Excel. */
export class FeuilleParseMenagesDto {
  nom!: string;
  ligne_entete!: number;
  colonnes_detectees!: string[];
  total_lignes!: number;
  lignes_valides!: number;
  lignes_invalides!: number;
}

export class ResultatParseMenagesDto {
  total_lignes!: number;
  lignes_valides!: number;
  lignes_invalides!: number;
  menages!: MenageParseDto[];
  erreurs!: ErreurParseDto[];
  feuilles?: FeuilleParseMenagesDto[];
  colonnes_detectees?: string[];
}

export interface ResultatImportMenageDto {
  type_import: 'menages';
  import_id: string;
  nom_fichier: string;
  empreinte_sha256: string;
  est_doublon: boolean;
  total_lignes: number;
  lignes_valides: number;
  lignes_invalides: number;
  menages_crees: number;
  menages_lies_ou_mis_a_jour: number;
  achats_valides: number;
  achats_non_valides: number;
  /**
   * Lignes importées sans type de foyer : chacune est signalée dans les
   * anomalies (« Type de foyer » manquant).
   */
  types_foyer_manquants: number;
  /**
   * Ménages enregistrés avec des champs manquants (ou un téléphone invalide),
   * nommés un par un : affichés dès la fin de l'import.
   */
  donnees_manquantes: ElementDonneesManquantes[];
  /** Distribution ciblée par l'import. */
  distribution_id?: string;
  distribution_nom?: string;
  distribution_region?: string;
  /** Projet (et donc Ministère/Bailleur) hérité par les ménages importés. */
  projet_id?: string;
  projet_titre?: string;
  projet_regions?: string[];
  ministere_nom?: string | null;
  bailleur_nom?: string | null;
  feuilles_detectees: string[];
  colonnes_detectees: string[];
  menages: MenageParseDto[];
  erreurs: ErreurParseDto[];
}

/** Libellé français du statut d'achat. */
export function libelleStatutAchat(statut: StatutAchatMenage): string {
  return statut === StatutAchatMenage.VALIDEE ? 'validée' : 'non validée';
}

/**
 * Normalise la colonne Excel `Achat` (`validée` / `non -validée` / `non validée` / variantes)
 * vers `{ achat_validee, statut_achat }`, ou retourne `null` si la valeur est invalide.
 */
export function normaliserStatutAchatExcel(raw: unknown): {
  achat_validee: boolean;
  statut_achat: StatutAchatMenage;
} | null {
  if (typeof raw === 'boolean') {
    return {
      achat_validee: raw,
      statut_achat: raw
        ? StatutAchatMenage.VALIDEE
        : StatutAchatMenage.NON_VALIDEE,
    };
  }

  const normalise = String(raw ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s\-_]+/g, ' ')
    .trim();

  if (!normalise) {
    return null;
  }

  if (
    normalise === 'validee' ||
    normalise === 'valide' ||
    normalise === 'oui' ||
    normalise === 'true' ||
    normalise === '1' ||
    normalise === 'ok'
  ) {
    return {
      achat_validee: true,
      statut_achat: StatutAchatMenage.VALIDEE,
    };
  }

  if (
    normalise === 'non validee' ||
    normalise === 'non valide' ||
    normalise === 'nonvalidee' ||
    normalise === 'nonvalide' ||
    normalise === 'non' ||
    normalise === 'false' ||
    normalise === '0'
  ) {
    return {
      achat_validee: false,
      statut_achat: StatutAchatMenage.NON_VALIDEE,
    };
  }

  return null;
}
