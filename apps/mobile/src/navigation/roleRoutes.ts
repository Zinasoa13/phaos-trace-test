/**
 * Routes Expo Router cibles par rôle.
 */
export const RoleRoutes = {
  CONNEXION: '/LoginScreen',
  CANAL_AGENT_TERRAIN: '/canal',
  VENTE_REVENDEUR: '/ventes/client-final',
  DISTRIBUTEUR: '/canal',
  RESPONSABLE_ENTREPRISE: '/ResponsableEntrepriseLookupScreen',
  RESPONSABLE_PRODUIT: '/activation-qr',
  SUPERADMIN: '/ResponsableEntrepriseLookupScreen',
} as const;

export type RoleRoute = (typeof RoleRoutes)[keyof typeof RoleRoutes];

export function estProfilRevendeur(
  roleName?: string | null,
  agentType?: string | null,
  subRole?: string | null,
): boolean {
  const r = (roleName || '').trim().toUpperCase();
  const a = (agentType || '').trim().toUpperCase();
  const s = (subRole || '').trim().toUpperCase();
  return r === 'REVENDEUR' || a === 'REVENDEUR' || s === 'REVENDEUR';
}

export function estAgentTerrainPhaos(
  roleName?: string | null,
  agentType?: string | null,
  subRole?: string | null,
): boolean {
  const r = (roleName || '').trim().toUpperCase();
  if (r === 'SUPERADMIN') return true;
  if (r !== 'AGENT_TERRAIN') return false;
  const a = (agentType || '').trim().toUpperCase();
  const s = (subRole || '').trim().toUpperCase();
  return a === 'INTERNE' || s === 'PHAOS';
}

export function getRoleInitialRoute(
  roleName?: string | null,
  agentType?: string | null,
  subRole?: string | null,
): RoleRoute {
  if (!roleName) return RoleRoutes.CONNEXION;
  if (estProfilRevendeur(roleName, agentType, subRole)) {
    return RoleRoutes.VENTE_REVENDEUR;
  }

  switch (roleName.trim().toUpperCase()) {
    case 'RESPONSABLE_ENTREPRISE':
      return RoleRoutes.RESPONSABLE_ENTREPRISE;

    case 'AGENT_TERRAIN':
    case 'DISTRIBUTEUR':
      return RoleRoutes.CANAL_AGENT_TERRAIN;

    case 'RESPONSABLE_PRODUIT':
    case 'RESPONSABLE_PRODUIT_STOCK':
    case 'INVENTAIRE':
      return RoleRoutes.RESPONSABLE_PRODUIT;

    case 'SUPERADMIN':
      return RoleRoutes.SUPERADMIN;

    default:
      return RoleRoutes.CONNEXION;
  }
}
