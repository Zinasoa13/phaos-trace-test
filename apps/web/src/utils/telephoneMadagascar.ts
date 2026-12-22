/**
 * Numéros malgaches au format « 03X XX XXX XX » (même règle que l'API :
 * mobiles 03X et fixes 020, indicatif +261 ou zéro
 * initial perdu par Excel acceptés).
 */
const PREFIXES_VALIDES = /^0(3[0-9]|20)\d{7}$/;

function chiffresNationaux(saisie: string): string {
  let chiffres = saisie.replace(/\D/g, '');
  if (chiffres.startsWith('00261')) chiffres = chiffres.slice(5);
  else if (chiffres.startsWith('261') && chiffres.length === 12) chiffres = chiffres.slice(3);
  if (chiffres.length === 9 && /^[23]/.test(chiffres)) chiffres = `0${chiffres}`;
  return chiffres;
}

/** Vrai si la saisie (non vide) est un numéro malgache reconnu. */
export function telephoneMadagascarValide(saisie: string | null | undefined): boolean {
  return PREFIXES_VALIDES.test(chiffresNationaux(saisie ?? ''));
}

/** Numéro formaté si reconnu, sinon la saisie telle quelle (ou null si vide). */
export function formaterTelephoneMadagascar(saisie: string | null | undefined): string | null {
  const texte = (saisie ?? '').trim();
  if (!texte) return null;
  const c = chiffresNationaux(texte);
  if (!PREFIXES_VALIDES.test(c)) return texte;
  return `${c.slice(0, 3)} ${c.slice(3, 5)} ${c.slice(5, 8)} ${c.slice(8, 10)}`;
}
