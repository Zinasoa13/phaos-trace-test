import { authenticatedFetch } from './api-client';

/** Délai maximal d'une requête de mouvement (identique aux distributions). */
export const DELAI_REQUETE_MOUVEMENT_MS = 120_000;

/** Erreur renvoyée par l'API : conserve le code HTTP pour décider de rejouer ou non. */
export class ErreurApi extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ErreurApi';
    this.status = status;
  }
}

/** Motifs d'échec réseau renvoyés par React Native, Android et iOS. */
const MOTIFS_ERREUR_TRANSPORT =
  /network request failed|failed to fetch|fetch failed|networkerror|network error|no route to host|host unreachable|connection (?:refused|reset|closed)|econnrefused|econnreset|unable to resolve host|could not retrieve file|aborted|abort|timed? ?out|timeout/i;

export function messageErreur(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Connexion au serveur impossible.';
}

/**
 * Vrai si l'échec vient du réseau (et non d'un refus de l'API) : le mouvement
 * peut alors être conservé sur le téléphone pour un envoi ultérieur.
 */
export function estErreurTransport(error: unknown): boolean {
  if (error instanceof ErreurApi) return false;
  return MOTIFS_ERREUR_TRANSPORT.test(messageErreur(error));
}

/** `authenticatedFetch` avec un délai maximal, pour ne pas rester bloqué hors couverture. */
export async function fetchAvecDelai(
  input: RequestInfo | URL,
  init: RequestInit = {},
  delaiMs = DELAI_REQUETE_MOUVEMENT_MS,
): Promise<Response> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), delaiMs);
  try {
    return await authenticatedFetch(input, { ...init, signal: controleur.signal });
  } finally {
    clearTimeout(minuteur);
  }
}

/** Lit le corps JSON d'une réponse et lève une `ErreurApi` si le statut est en échec. */
export async function lireReponseApi(response: Response, defaut: string): Promise<any> {
  const corps = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(corps?.message)
      ? corps.message.join(' | ')
      : corps?.message;
    throw new ErreurApi(response.status, message || `${defaut} (${response.status}).`);
  }
  return corps;
}
