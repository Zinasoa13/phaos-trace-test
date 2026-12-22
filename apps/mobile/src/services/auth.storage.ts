import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { normaliserProfilUtilisateur, type MobileUserProfile } from '../types/auth';

const TOKEN_KEY = 'phaos_mobile_access_token';
const REFRESH_TOKEN_KEY = 'phaos_mobile_refresh_token';
const USER_KEY = 'phaos_mobile_user_profile';

/**
 * Service de stockage sécurisé du token JWT et de la session utilisateur.
 * Utilise Expo SecureStore sur iOS / Android, avec repli compatible sur localStorage en environnement Web.
 */
export const authStorage = {
  /**
   * Récupère le jeton JWT d'accès.
   */
  async getAccessToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
      }
      return await SecureStore.getItemAsync(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  /**
   * Enregistre le jeton JWT d'accès.
   */
  async setAccessToken(token: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') throw new Error('Stockage local indisponible.');
      localStorage.setItem(TOKEN_KEY, token);
      return;
    }
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  },

  /**
   * Récupère le jeton de rafraîchissement.
   */
  async getRefreshToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        return typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_TOKEN_KEY) : null;
      }
      return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  /**
   * Enregistre le jeton de rafraîchissement.
   */
  async setRefreshToken(token: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') throw new Error('Stockage local indisponible.');
      localStorage.setItem(REFRESH_TOKEN_KEY, token);
      return;
    }
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
  },

  /**
   * Récupère le profil utilisateur mis en cache.
   */
  async getUser(): Promise<MobileUserProfile | null> {
    try {
      let raw: string | null = null;
      if (Platform.OS === 'web') {
        raw = typeof localStorage !== 'undefined' ? localStorage.getItem(USER_KEY) : null;
      } else {
        raw = await SecureStore.getItemAsync(USER_KEY);
      }
      return raw ? normaliserProfilUtilisateur(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  },

  /**
   * Enregistre le profil utilisateur.
   */
  async setUser(user: any): Promise<void> {
    const raw = JSON.stringify(user);
    if (Platform.OS === 'web') {
      if (typeof localStorage === 'undefined') throw new Error('Stockage local indisponible.');
      localStorage.setItem(USER_KEY, raw);
      return;
    }
    await SecureStore.setItemAsync(USER_KEY, raw);
  },

  /**
   * Purge complète des données d'authentification lors de la déconnexion.
   */
  async clearAuth(): Promise<void> {
    if (Platform.OS === 'web') {
      for (const key of [TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY]) {
        try { localStorage.removeItem(key); } catch { /* best-effort purge */ }
      }
      return;
    }

    await Promise.allSettled([
      SecureStore.deleteItemAsync(TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_KEY),
    ]);
  },
};
