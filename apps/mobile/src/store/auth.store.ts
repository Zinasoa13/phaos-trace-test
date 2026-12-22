import { create } from 'zustand';
import { authStorage } from '../services/auth.storage';
import { logoutApi, refreshMobileSession } from '../services/auth.api';
import { loginMobile, loginMobileByPin } from '../services/auth.service';
import { registerAuthSessionBridge } from '../services/auth-session';
import type { MobileUserProfile } from '../types/auth';

export type { MobileUserProfile } from '../types/auth';

import { API_BASE_URL as API_BASE } from '../services/api-base';
let logoutEnCours: Promise<void> | null = null;

interface MobileAuthState {
  user: MobileUserProfile | null;
  role: string | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  subscriptionBlocked: boolean;
  subscriptionBlockedMessage: string | null;

  // Actions
  login: (identifier: string, password: string) => Promise<string>;
  loginWithPin: (telephone: string, codePin: string) => Promise<string>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<boolean>;
  clearError: () => void;
  setSubscriptionBlocked: (message?: string) => void;
  clearSubscriptionBlocked: () => void;
}

export const useAuthStore = create<MobileAuthState>((set, get) => ({
  user: null,
  role: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,
  subscriptionBlocked: false,
  subscriptionBlockedMessage: null,

  login: async (identifier: string, password: string) => {
    set({ isLoading: true, error: null });

    try {
      const result = await loginMobile(identifier, password);

      set({
        user: result.user,
        role: result.roleName,
        token: result.accessToken,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        subscriptionBlocked: false,
        subscriptionBlockedMessage: null,
      });

      return result.initialRoute;
    } catch (err: any) {
      const message = err.message || 'Impossible de se connecter.';
      set({ isLoading: false, error: message });
      throw err;
    }
  },

  loginWithPin: async (telephone: string, codePin: string) => {
    set({ isLoading: true, error: null });

    try {
      const result = await loginMobileByPin(telephone, codePin);

      set({
        user: result.user,
        role: result.roleName,
        token: result.accessToken,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        subscriptionBlocked: false,
        subscriptionBlockedMessage: null,
      });

      return result.initialRoute;
    } catch (err: any) {
      const message = err.message || 'Impossible de se connecter.';
      set({ isLoading: false, error: message });
      throw err;
    }
  },

  logout: () => {
    if (logoutEnCours) return logoutEnCours;
    const accessToken = get().token;
    logoutEnCours = (async () => {
      try {
        const refreshToken = await authStorage.getRefreshToken();
        await logoutApi(accessToken, refreshToken);
      } catch {
        // L'effacement local doit aussi aboutir hors réseau ou après expiration du JWT.
      } finally {
        await authStorage.clearAuth();
        set({
          user: null,
          role: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
          error: null,
          subscriptionBlocked: false,
          subscriptionBlockedMessage: null,
        });
        logoutEnCours = null;
      }
    })();
    return logoutEnCours;
  },

  checkAuth: async () => {
    set({ isLoading: true });
    let token: string | null = null;
    let user: MobileUserProfile | null = null;
    try {
      token = await authStorage.getAccessToken();
      user = await authStorage.getUser();
      const refreshToken = await authStorage.getRefreshToken();
      if (!refreshToken) {
        await authStorage.clearAuth();
        set({ token: null, user: null, role: null, isAuthenticated: false, isLoading: false });
        return false;
      }

      if (token && user) {
        try {
          const response = await fetch(`${API_BASE}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${token}`, 'x-channel': 'MOBILE' },
          });
          if (response.ok) {
            const body = await response.json().catch(() => ({}));
            const profile = (body.data || body) as MobileUserProfile;
            await authStorage.setUser(profile);
            set({ token, user: profile, role: profile.role?.nom || null, isAuthenticated: true, isLoading: false, error: null });
            return true;
          }
          if (response.status !== 401 && response.status < 500) {
            await authStorage.clearAuth();
            set({ token: null, user: null, role: null, isAuthenticated: false, isLoading: false });
            return false;
          }
        } catch {
          // Keep a cached profile available offline; protected API requests still validate tokens server-side.
          set({ token, user, role: user.role?.nom || null, isAuthenticated: true, isLoading: false, error: null });
          return true;
        }
      }

      const renewed = await refreshMobileSession(refreshToken);
      if (!renewed) {
        await authStorage.clearAuth();
        set({ token: null, user: null, role: null, isAuthenticated: false, isLoading: false, error: null });
        return false;
      }
      await authStorage.setAccessToken(renewed.accessToken);
      await authStorage.setRefreshToken(renewed.refreshToken);
      const profile = (renewed.user as MobileUserProfile | undefined) || user;
      if (profile) await authStorage.setUser(profile);
      set({ token: renewed.accessToken, user: profile ?? null, role: profile?.role?.nom || null, isAuthenticated: Boolean(profile), isLoading: false, error: null });
      return Boolean(profile);
    } catch {
      if (token && user) {
        set({ token, user, role: user.role?.nom || null, isAuthenticated: true, isLoading: false });
        return true;
      }
      set({ token: null, user: null, role: null, isAuthenticated: false, isLoading: false });
      return false;
    }
  },

  clearError: () => set({ error: null }),
  setSubscriptionBlocked: (message) =>
    set({
      subscriptionBlocked: true,
      subscriptionBlockedMessage:
        message ||
        "Abonnement expiré ou inactif : le scan de numéro de série et la recherche de produits sont bloqués. Contactez le Superadmin.",
    }),
  clearSubscriptionBlocked: () =>
    set({
      subscriptionBlocked: false,
      subscriptionBlockedMessage: null,
    }),
}));

/**
 * Enregistrement du pont consommé par api-client.ts.
 * Cet enregistrement casse le cycle d'importation : api-client n'importe plus
 * le store, mais reçoit ses callbacks à l'initialisation de celui-ci.
 */
registerAuthSessionBridge({
  resetSession: () =>
    useAuthStore.setState({
      user: null,
      role: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      subscriptionBlocked: false,
      subscriptionBlockedMessage: null,
    }),
  setRenewedToken: (accessToken) =>
    useAuthStore.setState({ token: accessToken, isAuthenticated: true }),
  notifySubscriptionBlocked: (message) =>
    useAuthStore.getState().setSubscriptionBlocked(message),
});
