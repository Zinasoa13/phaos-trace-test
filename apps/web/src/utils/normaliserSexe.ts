/**
 * Dictionnaire exhaustif de normalisation du sexe des ménages.
 *
 * Les fichiers Excel importés peuvent contenir des variantes malgaches
 * (VAVY / LAHY), françaises (FEMME / HOMME), abrégées (V / L / F / H / M)
 * ou ponctuées (V. / L. / F. / H. / M.), avec des casses et des espaces
 * différentes. Ces listes couvrent les formats attendus afin d'afficher un
 * symbole universel dans l'interface.
 */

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

/**
 * Normalise une valeur de sexe brute vers un code, un symbole universel et
 * un libellé accessible.
 */
export function normaliserSexe(valeurBrute?: string | null): SexeNormalise {
  if (typeof valeurBrute !== 'string') return INCONNU;

  const valeur = valeurBrute.trim().replace(/\s+/g, ' ');
  if (!valeur) return INCONNU;

  if (VARIANTES_SEXE_FEMME.includes(valeur)) return FEMME;
  if (VARIANTES_SEXE_HOMME.includes(valeur)) return HOMME;

  // Repli insensible à la casse pour les variantes non listées explicitement.
  const majuscules = valeur.toUpperCase();
  if (VARIANTES_SEXE_FEMME.includes(majuscules)) return FEMME;
  if (VARIANTES_SEXE_HOMME.includes(majuscules)) return HOMME;

  return INCONNU;
}
