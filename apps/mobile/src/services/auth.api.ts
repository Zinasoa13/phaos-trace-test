import { API_BASE_URL, baseApiActive } from './api-base';

export interface MobileSessionRefresh {
  accessToken: string;
  refreshToken: string;
  user?: unknown;
}

/** Rotation mobile du refresh token (les tokens ne transitent que par SecureStore et cette réponse TLS). */
let refreshMobileInFlight: Promise<MobileSessionRefresh | null> | null = null;

export function refreshMobileSession(
  refreshToken: string,
  signal?: AbortSignal,
): Promise<MobileSessionRefresh | null> {
  if (refreshMobileInFlight) return refreshMobileInFlight;

  refreshMobileInFlight = (async () => {
    const base = baseApiActive() ?? API_BASE_URL;
    const response = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-channel': 'MOBILE',
      },
      body: JSON.stringify({ refreshToken }),
      signal,
    });

    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) {
      throw new Error(`Renouvellement temporairement indisponible (${response.status}).`);
    }

    const body = await response.json().catch(() => ({}));
    const accessToken = body.access_token || body.accessToken || body.data?.accessToken;
    const nextRefreshToken = body.refresh_token || body.refreshToken || body.data?.refreshToken;
    const user = body.user || body.data?.user;

    if (typeof accessToken !== 'string' || typeof nextRefreshToken !== 'string') {
      throw new Error('Réponse de renouvellement invalide.');
    }

    return { accessToken, refreshToken: nextRefreshToken, user };
  })().finally(() => {
    refreshMobileInFlight = null;
  });

  return refreshMobileInFlight;
}

/** Révoque la session avant l'effacement des jetons sur l'appareil. */
export async function logoutApi(
  accessToken: string | null,
  refreshToken: string | null,
): Promise<void> {
  if (!accessToken) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const envoyerLogout = (bearer: string, jetonRefresh: string | null) =>
      fetch(`${baseApiActive() ?? API_BASE_URL}/api/v1/auth/logout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-channel': 'MOBILE',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify(jetonRefresh ? { refreshToken: jetonRefresh } : {}),
        signal: controller.signal,
      });

    let response = await envoyerLogout(accessToken, refreshToken);
    if (response.status === 401 && refreshToken) {
      const renewed = await refreshMobileSession(refreshToken, controller.signal);
      if (renewed) {
        response = await envoyerLogout(renewed.accessToken, renewed.refreshToken);
      }
    }

    if (!response.ok) {
      throw new Error(`La révocation de la session a échoué (${response.status}).`);
    }
  } finally {
    clearTimeout(timeout);
  }
}