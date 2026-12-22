export function decrireCorpsErreurDolibarr(valeur: unknown): string {
  if (typeof valeur === 'string') return valeur || 'Réponse Dolibarr vide.';
  if (typeof valeur === 'number' || typeof valeur === 'boolean') {
    return String(valeur);
  }
  if (valeur instanceof Error) return valeur.message;

  if (typeof valeur === 'object' && valeur !== null) {
    const corps = valeur as Record<string, unknown>;
    for (const cle of ['message', 'error', 'detail']) {
      const champ = corps[cle];
      if (typeof champ === 'string' && champ.trim()) return champ;
      if (
        Array.isArray(champ) &&
        champ.length > 0 &&
        champ.every((element): element is string => typeof element === 'string')
      ) {
        return champ.join(', ');
      }
    }
    return 'Réponse Dolibarr non textuelle.';
  }

  return 'Réponse Dolibarr vide.';
}
