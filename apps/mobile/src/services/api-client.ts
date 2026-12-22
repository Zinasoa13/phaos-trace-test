import { getAuthSessionBridge } from './auth-session';
import { authStorage } from './auth.storage';
import { refreshMobileSession } from './auth.api';
import { baseApiActive } from './api-base';

let renouvellementEnCours: Promise<string | null> | null = null;

async function effacerSessionLocale(): Promise<void> {
  await authStorage.clearAuth();
  // Le store s'enregistre via auth-session.ts : aucun import direct api-client -> store.
  getAuthSessionBridge()?.resetSession();
}

async function verifierAbonnementExpire(response: Response): Promise<void> {
  if (response.status !== 403) return;
  try {
    const body = await response.clone().json();
    if (body && typeof body === 'object' && body.code === 'SUBSCRIPTION_EXPIRED') {
      getAuthSessionBridge()?.notifySubscriptionBlocked(
        typeof body.message === 'string' ? body.message : undefined,
      );
    }
  } catch {
    // Corps non-JSON ignoré
  }
}

async function renouvelerSession(tokenUtilise: string | null): Promise<string | null> {
  if (renouvellementEnCours) return renouvellementEnCours;
  renouvellementEnCours = (async () => {
    const tokenActuel = await authStorage.getAccessToken();
    if (tokenActuel && tokenUtilise && tokenActuel !== tokenUtilise) return tokenActuel;

    const refreshToken = await authStorage.getRefreshToken();
    if (!refreshToken) {
      await effacerSessionLocale();
      return null;
    }

    let renewed: Awaited<ReturnType<typeof refreshMobileSession>>;
    try {
      renewed = await refreshMobileSession(refreshToken);
    } catch {
      // Ne pas fermer une session locale à cause d'une panne réseau momentanée.
      return null;
    }
    if (!renewed) {
      await effacerSessionLocale();
      return null;
    }

    try {
      await authStorage.setAccessToken(renewed.accessToken);
      await authStorage.setRefreshToken(renewed.refreshToken);
      const user = renewed.user;
      if (user) await authStorage.setUser(user);
    } catch {
      await effacerSessionLocale();
      return null;
    }
    getAuthSessionBridge()?.setRenewedToken(renewed.accessToken);
    return renewed.accessToken;
  })().finally(() => { renouvellementEnCours = null; });
  return renouvellementEnCours;
}

const MARGE_EXPIRATION_JETON_MS = 90_000;

/**
 * Lit la date d'expiration d'un JWT sans vérifier sa signature.
 * Renvoie `null` si le jeton n'est pas décodable sur la plateforme courante.
 */
function expirationJeton(token: string): number | null {
  try {
    const segment = token.split('.')[1];
    if (!segment) return null;
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const complete = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const decodeur = (globalThis as { atob?: (valeur: string) => string }).atob;
    if (!decodeur) return null;
    const charge = JSON.parse(decodeur(complete)) as { exp?: unknown };
    return typeof charge.exp === 'number' ? charge.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Renouvelle le jeton avant l'envoi lorsqu'il est expiré ou sur le point de l'être.
 * Indispensable pour les requêtes multipart (distributions, ventes) : rejouer un
 * corps déjà consommé après un 401 peut échouer et faire croire à une panne réseau.
 */
async function obtenirJetonAcces(): Promise<string | null> {
  const token = await authStorage.getAccessToken();
  if (!token) return renouvelerSession(null);

  const expiration = expirationJeton(token);
  if (
    expiration !== null &&
    expiration <= Date.now() + MARGE_EXPIRATION_JETON_MS
  ) {
    const renouvele = await renouvelerSession(token);
    if (renouvele) return renouvele;
  }
  return token;
}

/**
 * Réécrit l'origine de l'URL vers l'adresse API qui a répondu au dernier
 * sondage réseau. Tous les services (ventes, distributions, auth, etc.)
 * utilisent ainsi la même adresse joignable, sans dépendre d'une IP figée.
 */
function avecBaseActive(input: RequestInfo | URL): RequestInfo | URL {
  const base = baseApiActive();
  if (!base) return input;

  let url: string | null = null;
  if (typeof input === 'string') {
    url = input;
  } else if (typeof URL !== 'undefined' && input instanceof URL) {
    url = input.toString();
  }
  if (!url || !/^https?:\/\//i.test(url)) return input;

  const chemin = url.replace(/^https?:\/\/[^/]+/i, '');
  return `${base}${chemin.startsWith('/') ? chemin : `/${chemin}`}`;
}

/** Authenticated Fetch Expo: one shared refresh and at most one replay. */
export async function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  let tokenUtilise = await obtenirJetonAcces();
  const headers = new Headers(init.headers);
  headers.set('x-channel', headers.get('x-channel') || 'MOBILE');
  headers.delete('authorization');

  if (tokenUtilise) headers.set('Authorization', `Bearer ${tokenUtilise}`);
  let response = await fetch(avecBaseActive(input), { ...init, headers });
  if (response.status !== 401) {
    await verifierAbonnementExpire(response);
    return response;
  }

  const tokenActuel = await authStorage.getAccessToken();
  const tokenRejeu = tokenActuel && tokenActuel !== tokenUtilise
    ? tokenActuel
    : await renouvelerSession(tokenUtilise);
  if (!tokenRejeu || tokenRejeu === tokenUtilise) return response;

  headers.set('Authorization', `Bearer ${tokenRejeu}`);
  response = await fetch(avecBaseActive(input), { ...init, headers });
  if (response.status === 401) await effacerSessionLocale();
  await verifierAbonnementExpire(response);
  return response;
}
