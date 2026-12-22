import { createHash } from 'crypto';

export function calculerSignatureCaracteristiques(
  valeurs: readonly (string | null | undefined)[],
): string {
  const normalisees = valeurs
    .map((valeur) => (valeur ?? '').toLowerCase().replace(/\s+/g, ''))
    .join('|');

  return createHash('sha256').update(normalisees).digest('hex');
}
