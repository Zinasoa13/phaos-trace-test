import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface EntrepotDto {
  id: string;
  nom: string;
  code: string;
  libelle_lieu: string;
  adresse?: string | null;
  description?: string | null;
  is_default: boolean;
  dolibarr_warehouse_id?: string | null;
  stock_disponible: number;
  organizations?: Array<{ id: string; name: string }>;
}

export interface LotDisponibleDto {
  id?: string | null;
  numero_lot: string;
  modele?: string;
  type_foyer?: string;
  regroupement?: string;
  nombre_produits: number;
  unites: number;
}

export interface CreerEntrepotPayload {
  nom: string;
  code?: string;
  adresse?: string;
  description?: string;
  entrepriseIds: string[];
  lots?: string[];
  lotIds?: string[];
}

export type MettreAJourEntrepotPayload = Partial<CreerEntrepotPayload> & {
  est_actif?: boolean;
};

async function demander<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await authenticatedFetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-channel': 'WEB',
      ...init.headers,
    },
  });
  if (!response.ok) throw await readApiError(response);
  const body = (await response.json()) as { data: T };
  return body.data;
}

export function listerEntrepots(): Promise<EntrepotDto[]> {
  return demander('/api/v1/entrepots');
}

export function listerLotsEntrepotDefaut(): Promise<LotDisponibleDto[]> {
  return demander('/api/v1/entrepots/lots-disponibles');
}

export function creerEntrepot(
  payload: CreerEntrepotPayload,
): Promise<EntrepotDto> {
  return demander('/api/v1/entrepots', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Met à jour un entrepôt et rattache d'éventuels lots (déplacement + Dolibarr). */
export function mettreAJourEntrepot(
  id: string,
  payload: MettreAJourEntrepotPayload,
): Promise<EntrepotDto> {
  return demander(`/api/v1/entrepots/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
