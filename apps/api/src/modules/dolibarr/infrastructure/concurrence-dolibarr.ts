/**
 * Exécution parallèle bornée des appels Dolibarr.
 *
 * Un appel REST Dolibarr coûte ~30 à 70 ms en local (davantage à distance) :
 * enchaîner N appels l'un après l'autre (une fiche par produit, un mouvement
 * par produit…) fait exploser le temps de réponse sur les gros lots. On lance
 * donc plusieurs appels à la fois, sans dépasser une limite raisonnable pour
 * ne pas saturer le serveur PHP/MariaDB de Dolibarr.
 */

const CONCURRENCE_PAR_DEFAUT = 5;
const CONCURRENCE_MAX = 20;

/** Nombre d'appels Dolibarr simultanés (variable DOLIBARR_CONCURRENCE, 5 par défaut). */
export function concurrenceDolibarr(): number {
  const valeur = Number.parseInt(process.env.DOLIBARR_CONCURRENCE ?? '', 10);
  if (!Number.isFinite(valeur) || valeur < 1) return CONCURRENCE_PAR_DEFAUT;
  return Math.min(valeur, CONCURRENCE_MAX);
}

/**
 * Applique `tache` à chaque élément avec au plus `limite` exécutions en cours.
 * Les résultats sont renvoyés dans l'ordre des éléments. Chaque tâche doit
 * gérer ses propres erreurs si l'on veut que les autres continuent.
 */
export async function executerAvecConcurrence<T, R>(
  elements: readonly T[],
  tache: (element: T, index: number) => Promise<R>,
  limite = concurrenceDolibarr(),
): Promise<R[]> {
  const resultats = new Array<R>(elements.length);
  let suivant = 0;
  const travailleurs = Array.from(
    { length: Math.min(Math.max(1, limite), elements.length) },
    async () => {
      while (suivant < elements.length) {
        const index = suivant++;
        resultats[index] = await tache(elements[index], index);
      }
    },
  );
  await Promise.all(travailleurs);
  return resultats;
}
