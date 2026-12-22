/**
 * Extrait le numéro de série d'une charge utile QR signée.
 *
 * Le QR physique encode une URL `…/{numero_serie}?s=…&t=…`. Cette fonction
 * retourne `null` lorsque la valeur n'est pas une URL (ex. code interne `QR-…`
 * ou numéro de série saisi directement).
 */
export function extraireNumeroSerieDuQr(valeur: string): string | null {
  try {
    const segments = new URL(valeur).pathname.split('/').filter(Boolean);
    const segment = segments[segments.length - 1];
    return segment ? decodeURIComponent(segment) : null;
  } catch {
    return null;
  }
}
