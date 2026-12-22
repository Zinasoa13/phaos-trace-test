import { create } from 'zustand';
import { hasWebSessionHint, loginApi, logoutApi, renewWebSession, type UserProfile, type LoginCredentials } from '../services/auth.api';

export function getRoleDefaultPath(roleName?: string): string {
  if (!roleName) return '/';
  const role = roleName.toUpperCase();
  if (role === 'SUPERADMIN') return '/admin';
  if (role === 'RESPONSABLE_PRODUIT') return '/admin/qrcodes/activation';
  if (role === 'RESPONSABLE_ENTREPRISE') return '/company';
  if (role === 'AGENT_TERRAIN') return '/company/verif';
  if (role === 'MINISTERE') return '/institution';
  return '/';
}

export interface SubscriptionExpiredInfo {
  message?: string;
  dateExpiration?: string;
  pourcentageRestant?: number;
}

interface AuthState {
  user: UserProfile | null;
  role: string | null;
  subRole: string | null;
  sous_role: string | null;
  accessToken: string | null;
  accessTokenExpiresAt: number | null;
  authenticatedAt: number | null;
  sessionExpired: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  subscriptionExpired: boolean;
  subscriptionExpiredInfo: SubscriptionExpiredInfo | null;
  login: (credentials: LoginCredentials, expectedRole?: string) => Promise<string>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  clearError: () => void;
  expireSession: () => void;
  setUser: (user: UserProfile) => void;
  setSubscriptionExpired: (info?: SubscriptionExpiredInfo) => void;
  clearSubscriptionExpired: () => void;
}

let logoutEnCours: Promise<void> | null = null;
let restaurationEnCours: Promise<void> | null = null;

function clearLegacyBrowserTokens(): void {
  try {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('phaos_web_auth');
  } catch { /* Ignore unavailable storage; current tokens remain memory-only. */ }
}

function profileState(user: UserProfile) {
  const role = user.role?.nom || null;
  const subRole = user.sous_role || null;
  return { user, role, subRole, sous_role: subRole, isAuthenticated: true };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  role: null,
  subRole: null,
  sous_role: null,
  accessToken: null,
  accessTokenExpiresAt: null,
  authenticatedAt: null,
  sessionExpired: false,
  isAuthenticated: false,
  isLoading: true,
  error: null,
  subscriptionExpired: false,
  subscriptionExpiredInfo: null,

  restoreSession: () => {
    if (restaurationEnCours) return restaurationEnCours;
    restaurationEnCours = (async () => {
      clearLegacyBrowserTokens();
      set({ isLoading: true });
      const sessionWasExpected = hasWebSessionHint();
      try {
        const session = await renewWebSession();
        if (session) {
          set({
            ...profileState(session.user),
            accessToken: session.accessToken,
            accessTokenExpiresAt: session.expiresAt,
            authenticatedAt: Date.now(),
            sessionExpired: false,
            isLoading: false,
            error: null,
          });
        } else {
          set({
            user: null,
            role: null,
            subRole: null,
            sous_role: null,
            accessToken: null,
            accessTokenExpiresAt: null,
            authenticatedAt: null,
            sessionExpired: false,
            isAuthenticated: false,
            isLoading: false,
          });
          if (sessionWasExpected) set({ sessionExpired: true });
        }
      } catch (error) {
        const message = error instanceof Error
          ? `Le renouvellement de session est indisponible : ${error.message}`
          : 'Le renouvellement de session est indisponible. Réessayez ou reconnectez-vous.';
        set({
          user: null,
          role: null,
          subRole: null,
          sous_role: null,
          accessToken: null,
          accessTokenExpiresAt: null,
          authenticatedAt: null,
          isLoading: false,
          isAuthenticated: false,
          error: sessionWasExpected ? message : null,
        });
      }
    })().finally(() => { restaurationEnCours = null; });
    return restaurationEnCours;
  },

  login: async (credentials, expectedRole) => {
    set({ isLoading: true, error: null });
    try {
      const result = await loginApi(credentials);
      if (expectedRole && result.user.role?.nom.toUpperCase() !== expectedRole.toUpperCase()) {
        const roleLabels: Record<string, string> = {
          RESPONSABLE_ENTREPRISE: 'Responsable Entreprise',
          MINISTERE: 'Ministère',
          SUPERADMIN: 'Superadmin',
        };
        const requiredRole = roleLabels[expectedRole.toUpperCase()] ?? expectedRole;
        try {
          await logoutApi(result.accessToken);
        } catch {
          // Keep the mismatch error visible even if the session revocation request fails.
        } finally {
          clearLegacyBrowserTokens();
        }
        set({
          user: null,
          role: null,
          subRole: null,
          sous_role: null,
          accessToken: null,
          accessTokenExpiresAt: null,
          authenticatedAt: null,
          sessionExpired: false,
          isAuthenticated: false,
          isLoading: false,
          error: `Ce compte n'est pas autorisé à accéder à cet espace. Un compte ${requiredRole} est requis.`,
        });
        throw new Error(`Ce compte n'est pas autorisé à accéder à cet espace. Un compte ${requiredRole} est requis.`);
      }
      clearLegacyBrowserTokens();
      set({
        ...profileState(result.user),
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.expiresAt,
        authenticatedAt: Date.now(),
        sessionExpired: false,
        isLoading: false,
        error: null,
        subscriptionExpired: false,
        subscriptionExpiredInfo: null,
      });
      return getRoleDefaultPath(result.user.role?.nom);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur lors de la connexion.';
      set({ isLoading: false, error: message });
      throw error;
    }
  },

  logout: () => {
    if (logoutEnCours) return logoutEnCours;
    const token = get().accessToken;
    logoutEnCours = (async () => {
      try { await logoutApi(token); }
      catch { /* Local sign-out must finish even when the API is unreachable. */ }
      finally {
        clearLegacyBrowserTokens();
        set({
          user: null,
          role: null,
          subRole: null,
          sous_role: null,
          accessToken: null,
          accessTokenExpiresAt: null,
          authenticatedAt: null,
          sessionExpired: false,
          isAuthenticated: false,
          isLoading: false,
          error: null,
          subscriptionExpired: false,
          subscriptionExpiredInfo: null,
        });
        logoutEnCours = null;
      }
    })();
    return logoutEnCours;
  },

  clearError: () => set({ error: null }),
  expireSession: () => set({
    user: null,
    role: null,
    subRole: null,
    sous_role: null,
    accessToken: null,
    accessTokenExpiresAt: null,
    authenticatedAt: null,
    isAuthenticated: false,
    isLoading: false,
    sessionExpired: true,
    error: null,
  }),
  setUser: (user) => set({ ...profileState(user), authenticatedAt: Date.now() }),
  setSubscriptionExpired: (info) =>
    set({
      subscriptionExpired: true,
      subscriptionExpiredInfo: info ?? null,
    }),
  clearSubscriptionExpired: () =>
    set({
      subscriptionExpired: false,
      subscriptionExpiredInfo: null,
    }),
}));
