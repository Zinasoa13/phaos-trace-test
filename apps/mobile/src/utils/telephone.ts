export interface ResultatNormalisationTelephone {
  valeur: string;
  valide: boolean;
  message?: string;
}

const SEPARATEURS = /[\s\-().]/g;

/**
 * Normalise un numéro saisi sur mobile vers le format local malgache
 * (10 chiffres commençant par 0). Les formats +261 / 261 / 00261 sont acceptés.
 *
 * La validation est volontairement stricte sur le nombre de chiffres : une
 * saisie à 11 chiffres (ex. 03224336202) est rejetée avant l'appel API afin
 * d'éviter un message trompeur « code PIN incorrect ».
 */
export function normaliserTelephoneMalagasy(
  brut: string,
): ResultatNormalisationTelephone {
  const compact = (brut ?? '').trim().replace(SEPARATEURS, '');

  if (!compact) {
    return {
      valeur: '',
      valide: false,
      message: 'Veuillez saisir votre numéro de téléphone.',
    };
  }

  let valeur = compact;
  if (valeur.startsWith('+261')) {
    valeur = `0${valeur.slice(4)}`;
  } else if (valeur.startsWith('00261')) {
    valeur = `0${valeur.slice(5)}`;
  } else if (valeur.startsWith('261')) {
    valeur = `0${valeur.slice(3)}`;
  }

  if (!/^\d+$/.test(valeur)) {
    return {
      valeur,
      valide: false,
      message:
        'Le numéro de téléphone ne doit contenir que des chiffres, par exemple 0322436202.',
    };
  }

  if (valeur.length !== 10) {
    return {
      valeur,
      valide: false,
      message: `Numéro invalide (${valeur.length} chiffres). Saisissez exactement 10 chiffres, par exemple 0322436202.`,
    };
  }

  if (!valeur.startsWith('0')) {
    return {
      valeur,
      valide: false,
      message:
        'Le numéro de téléphone doit commencer par 0, par exemple 0322436202.',
    };
  }

  return { valeur, valide: true };
}
