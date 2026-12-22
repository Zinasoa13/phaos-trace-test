import { authenticatedFetch } from './api-client';
import { logoutApi, refreshMobileSession, type MobileSessionRefresh } from './auth.api';
import { authStorage } from './auth.storage';
import { getRoleInitialRoute } from '../navigation/roleRoutes';
import { normaliserTelephoneMalagasy } from '../utils/telephone';
import type { MobileUserProfile } from '../types/auth';

import { API_BASE_URL as API_BASE } from './api-base';

export interface MobileLoginResult {
  accessToken: string;
  refreshToken: string; 
  user: MobileUserProfile;
  roleName: string | null;
  initialRoute: string;
}

export function normalizeRoleName(roleName?: string | null): string {
  return (roleName || '').trim().toUpperCase();
}

export function isFieldAgentRole(roleName?: string | null): boolean {
  return normalizeRoleName(roleName) === 'AGENT_TERRAIN';
}

export function isCompanyManagerRole(roleName?: string | null): boolean {
  return normalizeRoleName(roleName) === 'RESPONSABLE_ENTREPRISE';
}

export function getAgentTypeLabel(agentType?: string | null): string {
  switch ((agentType || '').trim().toUpperCase()) {
    case 'DISTRIBUTEUR':
      return 'Distributeur';
    case 'REVENDEUR':
      return 'Revendeur';
    case 'INTERNE':
      return 'Agent PHAOS';
    default:
      return 'Agent Terrain';
  }
}

export async function loginMobile(
  identifier: string,
  password: string,
): Promise<MobileLoginResult> {
  const trimmed = identifier.trim();
  const isEmail = trimmed.includes('@');
  const payload = {
    nom_utilisateur: isEmail ? undefined : trimmed,
    email: isEmail ? trimmed : undefined,
    mot_de_passe: password,
  };

  const response = await fetch(`${API_BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-channel': 'MOBILE',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(data.message || 'Identifiants incorrects ou compte inactif.');
    }
    if (response.status === 403) {
      throw new Error(
        data.message || "Accès refusé : votre profil n'est pas autorisé sur l'application mobile.",
      );
    }
    if (response.status === 400) {
      const msg = Array.isArray(data.message) ? data.message.join(' | ') : data.message;
      throw new Error(msg || 'Veuillez vérifier les informations saisies.');
    }
    throw new Error(data.message || `Erreur serveur (${response.status}).`);
  }

  const accessToken = data.access_token || data.accessToken || data.data?.accessToken;
  const refreshToken = data.refresh_token || data.refreshToken || data.data?.refreshToken;
  const user: MobileUserProfile | undefined = data.user || data.profil || data.data?.user;

  if (typeof accessToken !== 'string' || typeof refreshToken !== 'string' || !user) {
    throw new Error('Réponse invalide du serveur.');
  }

  try {
    await authStorage.setAccessToken(accessToken);
    await authStorage.setRefreshToken(refreshToken);
    await authStorage.setUser(user);
  } catch (storageError) {
    await authStorage.clearAuth();
    throw storageError;
  }

  const roleName = user.role?.nom || null;

  return {
    accessToken,
    refreshToken,
    user,
    roleName,
    initialRoute: getRoleInitialRoute(
      roleName || undefined,
      user.type_agent,
      user.sous_role,
    ),
  };
}

export async function loginMobileByPin(
  telephone: string,
  codePin: string,
): Promise<MobileLoginResult> {
  const telephoneNormalise = normaliserTelephoneMalagasy(telephone);
  if (!telephoneNormalise.valide) {
    throw new Error(
      telephoneNormalise.message ?? 'Numéro de téléphone invalide.',
    );
  }

  const response = await fetch(`${API_BASE}/api/v1/auth/login-pin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-channel': 'MOBILE',
    },
    body: JSON.stringify({
      telephone: telephoneNormalise.valeur,
      code_pin: codePin.trim(),
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error(data.message || 'Trop de tentatives. Réessayez plus tard.');
    }
    if (response.status === 401) {
      throw new Error(data.message || 'Numéro de téléphone ou code PIN incorrect.');
    }
    if (response.status === 403) {
      throw new Error(
        data.message || "Accès refusé : votre profil n'est pas autorisé sur l'application mobile.",
      );
    }
    throw new Error(data.message || `Erreur serveur (${response.status}).`);
  }

  const accessToken = data.access_token || data.accessToken || data.data?.accessToken;
  const refreshToken = data.refresh_token || data.refreshToken || data.data?.refreshToken;
  const user: MobileUserProfile | undefined = data.user || data.profil || data.data?.user;

  if (typeof accessToken !== 'string' || typeof refreshToken !== 'string' || !user) {
    throw new Error('Réponse invalide du serveur.');
  }

  try {
    await authStorage.setAccessToken(accessToken);
    await authStorage.setRefreshToken(refreshToken);
    await authStorage.setUser(user);
  } catch (storageError) {
    await authStorage.clearAuth();
    throw storageError;
  }

  const roleName = user.role?.nom || null;

  return {
    accessToken,
    refreshToken,
    user,
    roleName,
    initialRoute: getRoleInitialRoute(
      roleName || undefined,
      user.type_agent,
      user.sous_role,
    ),
  };
}

export async function fetchCurrentMobileUser(): Promise<MobileUserProfile | null> {
  const token = await authStorage.getAccessToken();
  if (!token) return null;

  const response = await authenticatedFetch(`${API_BASE}/api/v1/auth/me`, {
    headers: {
      'x-channel': 'MOBILE',
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) return null;
  const body = await response.json().catch(() => ({}));
  return (body.data ?? body.user ?? null) as MobileUserProfile | null;
}

export const authService = {
  login: loginMobile,
  refreshSession: (refreshToken: string, signal?: AbortSignal): Promise<MobileSessionRefresh | null> =>
    refreshMobileSession(refreshToken, signal),
  logout: logoutApi,
  fetchCurrentUser: fetchCurrentMobileUser,
  getRoleInitialRoute,
  isFieldAgentRole,
  isCompanyManagerRole,
  getAgentTypeLabel,
};

export default authService;
