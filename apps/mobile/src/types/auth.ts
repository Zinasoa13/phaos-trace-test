/**
 * Types d'authentification partagés.
 *
 * Ce fichier ne dépend d'aucun store ni service : il peut être importé par
 * auth.store, auth.service et api-client sans créer de cycle d'importation.
 */
export interface MobileUserProfile {
  id: string;
  nom_utilisateur?: string;
  email: string;
  prenom?: string;
  nom?: string;
  telephone?: string | null;
  adresse?: string | null;
  sous_role?: string;
  dolibarr_tiers_id?: string;
  est_actif?: boolean;
  est_suspendu?: boolean;
  type_agent?: string;
  id_role?: string;
  id_organisation?: string | null;
  date_creation?: string;
  date_mise_a_jour?: string;
  role: {
    id: string;
    nom: string;
    libelle?: string;
  };
  organisation?: {
    id: string;
    nom: string;
    code?: string;
    type?: string;
  } | null;
  permissions?: string[];
}

type ObjetJson = Record<string, unknown>;

function objetJson(value: unknown): ObjetJson | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as ObjetJson)
    : undefined;
}

function chaine(source: ObjetJson, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string') return value;
  }
  return undefined;
}

function booleen(source: ObjetJson, ...keys: string[]): boolean | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'boolean') return value;
  }
  return undefined;
}

function valeurRole(value: string): string {
  const anciensRoles: Record<string, string> = {
    SUPER_ADMIN: 'SUPERADMIN',
    COMPANY_MANAGER: 'RESPONSABLE_ENTREPRISE',
    STOCK_MANAGER: 'RESPONSABLE_PRODUIT',
    FIELD_AGENT: 'AGENT_TERRAIN',
    MINISTRY: 'MINISTERE',
    DONOR: 'BAILLEUR',
    RESELLER: 'REVENDEUR',
    DISTRIBUTOR: 'DISTRIBUTEUR',
  };
  return anciensRoles[value] ?? value;
}

function valeurTypeAgent(value: string | undefined): string | undefined {
  if (value === 'INTERNAL') return 'INTERNE';
  if (value === 'RESELLER') return 'REVENDEUR';
  if (value === 'DISTRIBUTOR') return 'DISTRIBUTEUR';
  return value;
}

function valeurTypeOrganisation(value: string | undefined): string | undefined {
  if (value === 'COMPANY') return 'ENTREPRISE';
  if (value === 'MINISTRY') return 'MINISTERE';
  if (value === 'DONOR') return 'BAILLEUR';
  if (value === 'RESELLER') return 'REVENDEUR';
  if (value === 'DISTRIBUTOR') return 'DISTRIBUTEUR';
  return value;
}

export function normaliserProfilUtilisateur(value: unknown): MobileUserProfile | null {
  const profil = objetJson(value);
  const roleAncien = profil && objetJson(profil.role);
  if (
    !profil ||
    typeof profil.id !== 'string' ||
    typeof profil.email !== 'string' ||
    !roleAncien ||
    typeof roleAncien.id !== 'string'
  ) {
    return null;
  }

  const nomRole = chaine(roleAncien, 'nom', 'name');
  if (!nomRole) return null;

  const organisationAncienne =
    objetJson(profil.organisation) ?? objetJson(profil.organization);
  const organisation =
    organisationAncienne && typeof organisationAncienne.id === 'string'
      ? {
          id: organisationAncienne.id,
          nom: chaine(organisationAncienne, 'nom', 'name') ?? '',
          code: chaine(organisationAncienne, 'code'),
          type: valeurTypeOrganisation(chaine(organisationAncienne, 'type')),
        }
      : undefined;
  const permissions = Array.isArray(profil.permissions)
    ? profil.permissions.filter((permission): permission is string => typeof permission === 'string')
    : undefined;

  return {
    id: profil.id,
    email: profil.email,
    nom_utilisateur: chaine(profil, 'nom_utilisateur', 'username'),
    prenom: chaine(profil, 'prenom', 'firstName'),
    nom: chaine(profil, 'nom', 'lastName'),
    telephone: chaine(profil, 'telephone', 'phoneNumber') ?? null,
    adresse: chaine(profil, 'adresse', 'address'),
    sous_role: chaine(profil, 'sous_role', 'subRole'),
    dolibarr_tiers_id: chaine(profil, 'dolibarr_tiers_id', 'dolibarrTiersId'),
    est_actif: booleen(profil, 'est_actif', 'isActive'),
    est_suspendu: booleen(profil, 'est_suspendu', 'isSuspended'),
    type_agent: valeurTypeAgent(chaine(profil, 'type_agent', 'agentType')),
    id_role: chaine(profil, 'id_role', 'roleId') ?? roleAncien.id,
    id_organisation:
      chaine(profil, 'id_organisation', 'organizationId') ??
      organisation?.id ??
      null,
    date_creation: chaine(profil, 'date_creation', 'createdAt'),
    date_mise_a_jour: chaine(profil, 'date_mise_a_jour', 'updatedAt'),
    role: {
      id: roleAncien.id,
      nom: valeurRole(nomRole),
      libelle: chaine(roleAncien, 'libelle', 'label'),
    },
    organisation,
    permissions,
  };
}
