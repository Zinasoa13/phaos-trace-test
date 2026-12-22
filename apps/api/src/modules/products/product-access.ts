import { ForbiddenException } from '@nestjs/common';
import { RoleName } from '../../common/enums';

export interface UtilisateurAccesProduit {
  role?: { name?: string } | string;
  organizationId?: string | null;
  entrepriseId?: string | null;
}

export function verifierAccesProduit(
  utilisateur: UtilisateurAccesProduit,
  entrepriseProduit?: string | null,
  options: { autoriserProduitNonRattache?: boolean } = {},
): void {
  const role = typeof utilisateur.role === 'string'
    ? utilisateur.role
    : utilisateur.role?.name;
  if (
    role === RoleName.SUPERADMIN ||
    role === 'SUPERADMIN' ||
    role === RoleName.AGENT_TERRAIN ||
    role === 'AGENT_TERRAIN'
  ) {
    return;
  }

  if (!entrepriseProduit) {
    if (options.autoriserProduitNonRattache) return;
    throw new ForbiddenException(
      'Accès refusé : le produit n’est rattaché à aucune organisation',
    );
  }

  const entrepriseUtilisateur = utilisateur.organizationId || utilisateur.entrepriseId;
  if (!entrepriseUtilisateur || entrepriseUtilisateur !== entrepriseProduit) {
    throw new ForbiddenException(
      'Accès refusé : produit rattaché à une autre organisation',
    );
  }
}
