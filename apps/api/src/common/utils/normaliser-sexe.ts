export const VARIANTES_SEXE_FEMME: string[] = [
  '♀',
  'VAVY', 'Vavy', 'vavy',
  'V', 'v',
  'V.', 'v.',
  'FEMME', 'Femme', 'femme',
  'FEMMES', 'Femmes', 'femmes',
  'FEMININ', 'Feminin', 'feminin',
  'FÉMININ', 'Féminin', 'féminin',
  'F', 'f',
  'F.', 'f.',
  'FEMALE', 'Female', 'female',
];

export const VARIANTES_SEXE_HOMME: string[] = [
  '♂',
  'LAHY', 'Lahy', 'lahy',
  'L', 'l',
  'L.', 'l.',
  'HOMME', 'Homme', 'homme',
  'HOMMES', 'Hommes', 'hommes',
  'MASCULIN', 'Masculin', 'masculin',
  'H', 'h',
  'H.', 'h.',
  'M', 'm',
  'M.', 'm.',
  'MALE', 'Male', 'male',
];

export type CodeSexe = 'FEMME' | 'HOMME' | 'INCONNU';
export type SymboleSexe = '♀' | '♂' | '—';

export interface SexeNormalise {
  code: CodeSexe;
  symbole: SymboleSexe;
  libelle: string;
}

const FEMME: SexeNormalise = {
  code: 'FEMME',
  symbole: '♀',
  libelle: 'Femme (Vavy)',
};

const HOMME: SexeNormalise = {
  code: 'HOMME',
  symbole: '♂',
  libelle: 'Homme (Lahy)',
};

const INCONNU: SexeNormalise = {
  code: 'INCONNU',
  symbole: '—',
  libelle: 'Non précisé',
};

const SET_FEMME = new Set(VARIANTES_SEXE_FEMME.map((v) => v.toUpperCase()));
const SET_HOMME = new Set(VARIANTES_SEXE_HOMME.map((v) => v.toUpperCase()));

/**
 * Normalise une valeur brute de sexe vers un code, un symbole universel (♀ / ♂)
 * et un libellé lisible.
 */
export function normaliserSexe(valeurBrute?: string | null): SexeNormalise {
  if (typeof valeurBrute !== 'string') return INCONNU;

  const valeur = valeurBrute.trim().replace(/\s+/g, ' ');
  if (!valeur) return INCONNU;

  const majuscules = valeur.toUpperCase();
  if (SET_FEMME.has(majuscules)) return FEMME;
  if (SET_HOMME.has(majuscules)) return HOMME;

  return INCONNU;
}

/**
 * Retourne le symbole normalisé ('♀' ou '♂') si la valeur est reconnue,
 * sinon la valeur nettoyée (ou null si vide).
 */
export function normaliserSymboleSexe(
  valeurBrute?: string | null,
): string | null {
  if (typeof valeurBrute !== 'string') return null;
  const valeur = valeurBrute.trim().replace(/\s+/g, ' ');
  if (!valeur) return null;

  const normalise = normaliserSexe(valeur);
  if (normalise.code === 'FEMME') return '♀';
  if (normalise.code === 'HOMME') return '♂';
  return valeur;
}
