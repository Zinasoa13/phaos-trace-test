/**
 * Numéros de téléphone malgaches, format d'affichage « 03X XX XXX XX ».
 *
 * Saisies acceptées (espaces, points, tirets et parenthèses ignorés) :
 *  - 0341234567 / 034 12 345 67 ;
 *  - +261 34 12 345 67 / 261341234567 / 00261341234567 ;
 *  - 341234567 (zéro initial perdu par Excel quand la cellule est numérique).
 *
 * Préfixes valides : 03X (mobiles) et 020 (fixes).
 */
export interface TelephoneNormalise {
  /** Valeur à enregistrer : formatée si valide, sinon la saisie nettoyée. */
  valeur: string | null;
  /** Vrai si le numéro respecte le format malgache. */
  valide: boolean;
  /** Vrai si aucun numéro n'a été saisi. */
  vide: boolean;
}

const PREFIXES_VALIDES = /^0(3[0-9]|20)\d{7}$/;

/** Chiffres seuls du numéro, ramenés à 10 chiffres commençant par 0 si possible. */
function chiffresNationaux(saisie: string): string {
  let chiffres = saisie.replace(/\D/g, '');
  if (chiffres.startsWith('00261')) chiffres = chiffres.slice(5);
  else if (chiffres.startsWith('261') && chiffres.length === 12) chiffres = chiffres.slice(3);
  if (chiffres.length === 9 && /^[23]/.test(chiffres)) chiffres = `0${chiffres}`;
  return chiffres;
}

export function formaterTelephoneMadagascar(chiffres: string): string {
  return `${chiffres.slice(0, 3)} ${chiffres.slice(3, 5)} ${chiffres.slice(5, 8)} ${chiffres.slice(8, 10)}`;
}

export function normaliserTelephoneMadagascar(
  saisie: string | number | null | undefined,
): TelephoneNormalise {
  const texte = saisie === null || saisie === undefined ? '' : String(saisie).trim();
  if (!texte) return { valeur: null, valide: false, vide: true };

  const chiffres = chiffresNationaux(texte);
  if (PREFIXES_VALIDES.test(chiffres)) {
    return { valeur: formaterTelephoneMadagascar(chiffres), valide: true, vide: false };
  }
  return { valeur: texte.replace(/\s+/g, ' '), valide: false, vide: false };
}
