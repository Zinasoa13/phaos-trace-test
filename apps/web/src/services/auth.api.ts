function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_URL?.trim();
  const page = typeof window !== 'undefined' ? window.location : undefined;
  if (!configured) {
    return page ? `${page.protocol}//${page.hostname}:3000` : 'http://localhost:3000';
  }

  try {
    const apiUrl = new URL(configured);
    const isLoopback = (hostname: string) => ['localhost', '127.0.0.1', '[::1]', '::1'].includes(hostname);
    // localhost and 127.0.0.1 are different cookie hosts; align both API
    // requests with the host used to open the Web application in development.
    if (import.meta.env.DEV && page && isLoopback(page.hostname) && isLoopback(apiUrl.hostname)) {
      apiUrl.hostname = page.hostname;
    }
    return apiUrl.toString().replace(/\/$/, '');
  } catch {
    throw new Error('VITE_API_URL doit contenir une URL API valide.');
  }
}

const API_BASE = resolveApiBase();
const WEB_SESSION_HINT_KEY = 'phaos_web_session_hint';

export function hasWebSessionHint(): boolean {
  try { return localStorage.getItem(WEB_SESSION_HINT_KEY) === '1'; } catch { return false; }
}

function setWebSessionHint(present: boolean): void {
  try {
    if (present) localStorage.setItem(WEB_SESSION_HINT_KEY, '1');
    else localStorage.removeItem(WEB_SESSION_HINT_KEY);
  } catch { /* This is only a request-avoidance hint; the cookie stays HttpOnly. */ }
}

export interface UserProfile {
  id: string;
  nom_utilisateur?: string;
  email: string;
  prenom?: string;
  nom?: string;
  telephone?: string | null;
  sous_role?: string;
  dolibarr_tiers_id?: string;
  est_actif?: boolean;
  est_suspendu?: boolean;
  doit_changer_mot_de_passe?: boolean;
  type_agent?: string;
  id_role?: string;
  id_organisation?: string | null;
  date_creation?: string;
  date_mise_a_jour?: string;
  role: { id: string; nom: string; libelle?: string };
  organisation?: { id: string; nom: string; code?: string; type?: string } | null;
  permissions?: string[];
  derniere_connexion?: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  accessToken: string;
  access_token: string;
  expiresAt: number;
  user: UserProfile;
  profil: UserProfile;
}

export interface LoginCredentials { identifier: string; password: string }
export interface WebSessionRefresh { accessToken: string; expiresAt: number; user: UserProfile }

let renouvellementWebEnCours: Promise<WebSessionRefresh | null> | null = null;

function expirationDuJeton(accessToken: string): number {
  const partiePayload = accessToken.split('.')[1];
  if (!partiePayload) throw new Error('Jeton d’accès invalide.');

  const base64 = partiePayload.replace(/-/g, '+').replace(/_/g, '/');
  const base64Rembourre = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  let claims: { exp?: unknown };
  try {
    claims = JSON.parse(atob(base64Rembourre)) as { exp?: unknown };
  } catch {
    throw new Error('Expiration du jeton d’accès illisible.');
  }
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
    throw new Error('Le jeton d’accès ne contient pas de date d’expiration valide.');
  }
  return claims.exp * 1000;
}

export async function loginApi(credentials: LoginCredentials): Promise<LoginResponse> {
  const isEmail = credentials.identifier.includes('@');
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/v1/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
      body: JSON.stringify({
        nom_utilisateur: isEmail ? undefined : credentials.identifier.trim(),
        email: isEmail ? credentials.identifier.trim() : undefined,
        mot_de_passe: credentials.password,
      }),
    });
  } catch {
    throw new Error('Impossible de contacter le serveur. Vérifiez votre connexion.');
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(body.message) ? body.message.join(' | ') : body.message;
    if (response.status === 401) throw new Error(message || 'Identifiants incorrects ou compte inactif.');
    if (response.status === 403) throw new Error(message || 'Accès refusé pour ce profil sur le Web.');
    if (response.status === 400) throw new Error(message || 'Les champs fournis sont invalides.');
    throw new Error(message || `Erreur serveur (${response.status}).`);
  }

  const accessToken = body.access_token || body.accessToken || body.data?.accessToken;
  const user = body.user || body.profil || body.data?.user;
  if (typeof accessToken !== 'string' || !user) throw new Error('Réponse de connexion invalide.');
  const expiresAt = expirationDuJeton(accessToken);
  setWebSessionHint(true);
  return {
    success: true,
    message: body.message || 'Authentification réussie.',
    accessToken,
    access_token: accessToken,
    expiresAt,
    user,
    profil: user,
  };
}

/** Uses the HttpOnly refresh cookie. Only one refresh is sent at a time per browser tab. */
export function renewWebSession(): Promise<WebSessionRefresh | null> {
  if (!hasWebSessionHint()) return Promise.resolve(null);
  if (renouvellementWebEnCours) return renouvellementWebEnCours;
  renouvellementWebEnCours = (async () => {
    const response = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
      body: '{}',
    });
    if (response.status === 401 || response.status === 403) {
      setWebSessionHint(false);
      return null;
    }
    if (!response.ok) throw new Error(`Renouvellement temporairement indisponible (${response.status}).`);
    const body = await response.json().catch(() => ({}));
    const accessToken = body.access_token || body.accessToken || body.data?.accessToken;
    const user = body.user || body.data?.user;
    if (typeof accessToken !== 'string' || !user) throw new Error('Réponse de renouvellement invalide.');
    return { accessToken, expiresAt: expirationDuJeton(accessToken), user };
  })().finally(() => { renouvellementWebEnCours = null; });
  return renouvellementWebEnCours;
}

/** Revokes the session before the local access token is removed. */
export async function logoutApi(accessToken: string | null): Promise<void> {
  if (!accessToken) {
    setWebSessionHint(false);
    return;
  }
  const envoyerLogout = (token: string) => fetch(`${API_BASE}/api/v1/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB', Authorization: `Bearer ${token}` },
    body: '{}',
  });

  try {
    let response = await envoyerLogout(accessToken);
    if (response.status === 401) {
      const renewed = await renewWebSession();
      if (renewed) response = await envoyerLogout(renewed.accessToken);
    }
    if (!response.ok) throw new Error(`La révocation de la session a échoué (${response.status}).`);
  } finally {
    setWebSessionHint(false);
  }
}

// ─── Mot de passe oublié (Responsable entreprise, Ministère) ────────────────

async function lireMessageErreur(response: Response, defaut: string): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === 'string' && body.message.trim()) return body.message;
    if (Array.isArray(body.message)) {
      const lignes = body.message.filter((l): l is string => typeof l === 'string' && l.trim().length > 0);
      if (lignes.length) return lignes.join(' ');
    }
  } catch { /* corps non JSON */ }
  if (response.status === 429) return 'Trop de demandes. Réessayez dans quelques minutes.';
  return defaut;
}

async function appelPublic<T>(chemin: string, init: RequestInit, erreurParDefaut: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${chemin}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB', ...(init.headers ?? {}) },
      credentials: 'include',
    });
  } catch {
    throw new Error('Serveur injoignable. Vérifiez votre connexion et réessayez.');
  }
  if (!response.ok) throw new Error(await lireMessageErreur(response, erreurParDefaut));
  return (await response.json()) as T;
}

/** Envoie l'e-mail de modification du mot de passe (réponse identique que le compte existe ou non). */
export async function demanderReinitialisationMotDePasse(email: string): Promise<string> {
  const body = await appelPublic<{ message: string }>(
    '/api/v1/auth/password/forgot',
    { method: 'POST', body: JSON.stringify({ email }) },
    "La demande n'a pas pu être envoyée.",
  );
  return body.message;
}

/** Vérifie qu'un lien reçu par e-mail est encore valide. */
export async function verifierLienReinitialisation(token: string): Promise<{ email: string; expire_le: string }> {
  const body = await appelPublic<{ data: { email: string; expire_le: string } }>(
    `/api/v1/auth/password/reset/verify?token=${encodeURIComponent(token)}`,
    { method: 'GET' },
    'Ce lien de modification est invalide ou a expiré.',
  );
  return body.data;
}

/** Enregistre le nouveau mot de passe ; toutes les sessions du compte sont fermées. */
export async function reinitialiserMotDePasse(token: string, nouveauMotDePasse: string): Promise<string> {
  const body = await appelPublic<{ message: string }>(
    '/api/v1/auth/password/reset',
    { method: 'POST', body: JSON.stringify({ token, nouveau_mot_de_passe: nouveauMotDePasse }) },
    "Le mot de passe n'a pas pu être modifié.",
  );
  setWebSessionHint(false);
  return body.message;
}
