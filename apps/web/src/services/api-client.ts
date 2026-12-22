import { hasWebSessionHint, renewWebSession, type WebSessionRefresh } from './auth.api';
import { useAuthStore } from '../store/auth.store';

const REFRESH_BEFORE_EXPIRY_MS = 30_000;
const SESSION_EXPIRED_MESSAGE = 'Votre session a expiré après 30 minutes de validité. Reconnectez-vous pour reprendre votre navigation.';

function clearLocalAuth(sessionExpired = false): void {
  if (sessionExpired) {
    useAuthStore.getState().expireSession();
    return;
  }
  useAuthStore.setState({
    user: null,
    role: null,
    subRole: null,
    sous_role: null,
    accessToken: null,
    accessTokenExpiresAt: null,
    authenticatedAt: null,
    isAuthenticated: false,
    isLoading: false,
  });
}

function storeRefreshedSession(session: WebSessionRefresh) {
  const current = useAuthStore.getState();
  useAuthStore.setState({
    user: session.user,
    role: session.user.role?.nom ?? null,
    subRole: session.user.sous_role ?? null,
    sous_role: session.user.sous_role ?? null,
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.expiresAt,
    authenticatedAt: current.authenticatedAt ?? Date.now(),
    isAuthenticated: true,
    isLoading: false,
    sessionExpired: false,
  });
}

function avecToken(init: RequestInit, token: string | null): RequestInit {
  const headers = new Headers(init.headers);
  headers.set('x-channel', headers.get('x-channel') || 'WEB');
  headers.delete('authorization');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return { ...init, headers, credentials: init.credentials ?? 'include' };
}

/** Erreur HTTP portant le message exact renvoyé par l'API (body.message). */
export class ApiError extends Error {
  readonly status: number;
  readonly body?: unknown;

  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/** Extrait `message` d'un corps d'erreur NestJS (string ou string[]). */
export function messageFromApiBody(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const message = (body as { message?: unknown }).message;
  if (typeof message === 'string' && message.trim()) return message;
  if (Array.isArray(message)) {
    const lignes = message.filter((ligne): ligne is string => typeof ligne === 'string' && ligne.trim().length > 0);
    if (lignes.length > 0) return lignes.join(' | ');
  }
  return fallback;
}

/** Construit l'erreur à partir d'une réponse HTTP en échec (400, 403, 500…). */
export async function readApiError(response: Response): Promise<ApiError> {
  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    body = undefined;
  }

  if (response.status === 403 && body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (record.code === 'SUBSCRIPTION_EXPIRED') {
      useAuthStore.getState().setSubscriptionExpired({
        message: typeof record.message === 'string' ? record.message : undefined,
        dateExpiration:
          typeof record.date_expiration === 'string'
            ? record.date_expiration
            : undefined,
        pourcentageRestant:
          typeof record.pourcentage_restant === 'number'
            ? record.pourcentage_restant
            : undefined,
      });
    }
  }

  return new ApiError(
    response.status,
    messageFromApiBody(body, `Erreur HTTP ${response.status}`),
    body,
  );
}

/** Fetch protégée : un refresh partagé et un rejeu maximum par requête. */
export async function authenticatedFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const initialState = useAuthStore.getState();
  let tokenPourRequete = initialState.accessToken;
  let refreshTente = false;
  const sessionEtaitAttendue = Boolean(tokenPourRequete || hasWebSessionHint());
  const expiration = initialState.accessTokenExpiresAt;
  const renouvellementNecessaire = !tokenPourRequete ||
    (expiration !== null && Date.now() >= expiration - REFRESH_BEFORE_EXPIRY_MS);

  if (renouvellementNecessaire) {
    refreshTente = true;
    try {
      const session = await renewWebSession();
      if (session) {
        storeRefreshedSession(session);
        tokenPourRequete = session.accessToken;
      } else if (tokenPourRequete && expiration !== null && Date.now() >= expiration) {
        clearLocalAuth(true);
        throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
      } else if (!tokenPourRequete && sessionEtaitAttendue) {
        clearLocalAuth(true);
        throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
      } else if (!tokenPourRequete) {
        clearLocalAuth();
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (tokenPourRequete && expiration !== null && Date.now() >= expiration) {
        clearLocalAuth(true);
        throw new ApiError(401, SESSION_EXPIRED_MESSAGE, error);
      }
    }
  }

  let response = await fetch(input, avecToken(init, tokenPourRequete));

  if (response.status === 401) {
    const latestAccessToken = useAuthStore.getState().accessToken;
    if (latestAccessToken && latestAccessToken !== tokenPourRequete) {
      tokenPourRequete = latestAccessToken;
    } else if (!refreshTente) {
      refreshTente = true;
      try {
        const session = await renewWebSession();
        if (!session) {
          clearLocalAuth(Boolean(tokenPourRequete));
          if (tokenPourRequete) throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
          throw await readApiError(response);
        }
        storeRefreshedSession(session);
        tokenPourRequete = session.accessToken;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        clearLocalAuth(Boolean(tokenPourRequete));
        if (tokenPourRequete) throw new ApiError(401, SESSION_EXPIRED_MESSAGE, error);
        throw await readApiError(response);
      }
    } else {
      clearLocalAuth(Boolean(tokenPourRequete));
      if (tokenPourRequete) throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
      throw await readApiError(response);
    }

    response = await fetch(input, avecToken(init, tokenPourRequete));
    if (response.status === 401) {
      clearLocalAuth(true);
      throw new ApiError(401, SESSION_EXPIRED_MESSAGE);
    }
  }

  if (!response.ok) throw await readApiError(response);
  return response;
}
