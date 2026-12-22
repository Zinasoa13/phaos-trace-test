import { authenticatedFetch, readApiError } from './api-client';
/**
 * Service d'appel API pour la gestion des utilisateurs.
 * Communique avec le backend PHAOS TRACE (NestJS).
 */

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

/** Définit les en-têtes métier; authenticatedFetch ajoute le JWT en mémoire. */
function getAuthHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

// ─── Types ───────────────────────────────────────────────────────────────────

export type AgentType = 'INTERNE' | 'DISTRIBUTEUR';

export type RoleUtilisateur =
  | 'SUPERADMIN'
  | 'RESPONSABLE_ENTREPRISE'
  | 'RESPONSABLE_PRODUIT'
  | 'AGENT_TERRAIN'
  | 'MINISTERE';

export interface CreateUserPayload {
  nom_utilisateur?: string;
  email?: string;
  prenom: string;
  prenoms?: string;
  nom: string;
  id_role?: string;
  role?: RoleUtilisateur;
  type?: 'MINISTERE';
  nom_responsable?: string;
  contact?: string;
  telephone?: string;
  code_pin?: string;
  adresse?: string;
  sous_role?: string;
  id_organisation?: string | null;
  /** Projets portés par un compte Ministère. */
  projet_ids?: string[];
  lot_produit_id?: string;
  type_agent?: AgentType;
  dolibarr_tiers_id?: string;
  // Synchronisation Dolibarr
  nom_tiers?: string;
  type_client?: string;
  code_postal?: string;
  ville?: string;
  email_tiers?: string;
  telephone_tiers?: string;
}

export interface UpdateUserPayload {
  nom?: string;
  prenoms?: string;
  nom_responsable?: string;
  contact?: string;
  email?: string;
  telephone?: string;
  adresse?: string;
  dolibarr_tiers_id?: string;
  code_pin?: string;
  id_entrepot?: string | null;
}

/** Contrat strict de création d'un Agent terrain par le Superadmin. */
export interface CreateAgentTerrainPayload {
  role: 'AGENT_TERRAIN';
  nom: string;
  prenoms: string;
  telephone: string;
  /** Code PIN numérique à exactement 4 chiffres. */
  code_pin: string;
}

export interface UtilisateurDto {
  id: string;
  nom_utilisateur: string;
  email: string;
  prenom: string;
  prenoms?: string;
  nom: string;
  telephone: string | null;
  adresse: string | null;
  est_actif: boolean;
  est_suspendu: boolean;
  sous_role: string | null;
  date_creation: string;
  date_mise_a_jour: string;
  dolibarr_tiers_id: string | null;
  id_role: string;
  id_organisation: string | null;
  type_agent: AgentType | null;
  /** Projets portés (comptes Ministère). */
  projet_ids?: string[];
  /** Union des régions des projets portés. */
  regions?: string[];
  nom_organisation?: string | null;
  nom_responsable?: string | null;
  contact?: string | null;
  type?: string | null;
  id_entrepot?: string | null;
  /** Indique que l'utilisateur doit définir un nouveau mot de passe. */
  doit_changer_mot_de_passe?: boolean;
  role: { id: string; nom: string; libelle: string } | null;
  organisation: {
    id: string;
    nom: string;
    type?: string;
    code?: string;
  } | null;
}

export interface CreateUserResponse {
  success: boolean;
  message: string;
  data: {
    utilisateur: UtilisateurDto;
    mot_de_passe_temporaire: string;
    email_envoye?: boolean;
    erreur_email?: string;
  };
}

interface ApiCreateUserResponse {
  success: boolean;
  message: string;
  data: {
    utilisateur: UtilisateurDto;
    mot_de_passe_temporaire?: string;
    motDePasseTemporaire?: string;
    email_envoye?: boolean;
    emailEnvoye?: boolean;
    erreur_email?: string;
    erreurEmail?: string;
  };
}

export interface CreateAgentTerrainResponse {
  success: boolean;
  message: string;
  data: {
    utilisateur: UtilisateurDto;
  };
}

export interface ListUsersResponse {
  success: boolean;
  data: UtilisateurDto[];
}

/** Supprime les champs vides (`""`, `null`, `undefined`) avant envoi à l'API. */
export function nettoyerPayload<T extends Record<string, unknown>>(payload: T): Partial<T> {
  const propre: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(payload)) {
    if (valeur === undefined || valeur === null) continue;
    if (typeof valeur === 'string') {
      const texte = valeur.trim();
      if (texte) propre[cle] = texte;
      continue;
    }
    if (typeof valeur === 'object' && !Array.isArray(valeur)) {
      const imbrique = nettoyerPayload(valeur as Record<string, unknown>);
      if (Object.keys(imbrique).length > 0) propre[cle] = imbrique;
      continue;
    }
    propre[cle] = valeur;
  }
  return propre as Partial<T>;
}

// ─── API Calls ───────────────────────────────────────────────────────────────

/**
 * Crée un compte utilisateur (Superadmin uniquement).
 * Retourne l'utilisateur créé + le mot de passe temporaire en clair (une seule fois).
 * Les erreurs HTTP (400, 409…) portent le `body.message` exact de l'API.
 */
export async function createUser(payload: CreateUserPayload): Promise<CreateUserResponse> {
  const endpoint = payload.type === 'MINISTERE' ? 'users/ministeres' : 'users';
  const res = await authenticatedFetch(`${API_BASE}/api/v1/${endpoint}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(nettoyerPayload(payload as unknown as Record<string, unknown>)),
  });

  if (!res.ok) throw await readApiError(res);
  const response = (await res.json()) as ApiCreateUserResponse;
  const temporaryPassword =
    response.data.mot_de_passe_temporaire ?? response.data.motDePasseTemporaire;
  if (typeof temporaryPassword !== 'string') {
    throw new Error("La réponse de création ne contient pas le mot de passe temporaire.");
  }
  return {
    success: response.success,
    message: response.message,
    data: {
      utilisateur: response.data.utilisateur,
      mot_de_passe_temporaire: temporaryPassword,
      email_envoye: response.data.email_envoye ?? response.data.emailEnvoye,
      erreur_email: response.data.erreur_email ?? response.data.erreurEmail,
    },
  };
}

/**
 * Crée un Agent terrain (AGENT_TERRAIN) via le contrat français dédié.
 * Aucune synchronisation Dolibarr n'est déclenchée côté API.
 */
export async function createAgentTerrain(
  payload: CreateAgentTerrainPayload,
): Promise<CreateAgentTerrainResponse> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/users/agents-terrain`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(nettoyerPayload(payload as unknown as Record<string, unknown>)),
  });

  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<CreateAgentTerrainResponse>;
}

/**
 * Récupère la liste de tous les utilisateurs.
 */
export async function listUsers(idOrganisation?: string): Promise<ListUsersResponse> {
  const params = idOrganisation ? `?id_organisation=${encodeURIComponent(idOrganisation)}` : '';
  const res = await authenticatedFetch(`${API_BASE}/api/v1/users${params}`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });

  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<ListUsersResponse>;
}

export async function updateUser(
  id: string,
  payload: UpdateUserPayload,
): Promise<UtilisateurDto> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/users/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        ...nettoyerPayload(payload as unknown as Record<string, unknown>),
        ...(payload.id_entrepot === null ? { id_entrepot: null } : {}),
      }),
    },
  );
  if (!res.ok) throw await readApiError(res);
  const response = (await res.json()) as { data: UtilisateurDto };
  return response.data;
}

export async function deleteUser(id: string): Promise<void> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/users/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: getAuthHeaders(),
    },
  );
  if (!res.ok) throw await readApiError(res);
}

/**
 * Récupère la liste des rôles disponibles.
 */
export async function listRoles(): Promise<{ id: string; nom: string; libelle: string }[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/roles`, {
    method: 'GET',
    headers: getAuthHeaders(),
  });

  if (!res.ok) throw await readApiError(res);
  const body = await res.json();
  return body.data ?? [];
}

/**
 * Change le mot de passe de l'utilisateur connecté depuis son profil.
 * Le drapeau `doit_changer_mot_de_passe` repasse à `false` côté API.
 */
export async function changerMotDePasseProfil(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/users/me/password`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      oldPassword: payload.currentPassword,
      newPassword: payload.newPassword,
    }),
  });

  if (!res.ok) throw await readApiError(res);
  return res.json() as Promise<{ message: string }>;
}

export interface BulkPasswordAccountResult {
  id_utilisateur: string;
  id_organisation: string | null;
  nom_organisation: string;
  type: 'MINISTERE';
  email: string;
  nom_utilisateur: string;
  mot_de_passe_genere: string;
  dolibarr_tiers_id: string | null;
  email_envoye: boolean;
  erreur_email?: string;
}

export interface BulkInstitutionalPasswordResult {
  total: number;
  succes_generation: number;
  succes_envoi_email: number;
  echecs_envoi_email: number;
  resultats: BulkPasswordAccountResult[];
}

export async function generateInstitutionalPasswordsBulk(
  type: 'ALL' | 'MINISTERE' = 'ALL',
): Promise<BulkInstitutionalPasswordResult> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/users/institutions/generate-passwords`,
    {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ type }),
    },
  );
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data: BulkInstitutionalPasswordResult };
  return body.data;
}

export async function deleteImportedInstitutionalUsers(): Promise<{
  organisations_supprimees: number;
  utilisateurs_supprimes: number;
}> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/users/institutions/imported`,
    {
      method: 'DELETE',
      headers: getAuthHeaders(),
    },
  );
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as {
    data: { organisations_supprimees: number; utilisateurs_supprimes: number };
  };
  return body.data;
}

export interface ModificationProfil {
  prenom?: string;
  nom?: string;
  email?: string;
  telephone?: string;
  mot_de_passe_actuel?: string;
}

export async function modifierMonProfil(payload: ModificationProfil): Promise<{
  message: string;
  changements: Array<{ champ: string; avant: string; apres: string }>;
  profil?: { prenom: string; nom: string; email: string; telephone: string | null };
}> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/users/me`, {
    method: 'PATCH',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await readApiError(res);
  return res.json();
}
