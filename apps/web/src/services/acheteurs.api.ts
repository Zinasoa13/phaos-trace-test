import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type TypeOperationAcheteur =
  | 'VENTE_REVENDEUR'
  | 'VENTE_MENAGE_REVENDEUR';

export interface AcheteurItem {
  id: string;
  type_vente: TypeOperationAcheteur;
  date_vente: string;
  region: string | null;
  acheteur: {
    id: string | null;
    type: 'REVENDEUR' | 'CLIENT';
    nom_complet: string | null;
    raison_sociale: string | null;
    telephone: string | null;
    contact: string | null;
    adresse: string | null;
    point_vente: string | null;
    identifiant: string | null;
    cin: string | null;
    organisation: string | null;
    region: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  revendeur_vendeur: {
    id: string | null;
    nom_complet: string | null;
    telephone: string | null;
    adresse: string | null;
    identifiant: string | null;
  } | null;
  produits: Array<{
    id: string;
    numero_serie: string | null;
    modele: string | null;
  }>;
  /** Suivis d'usage SAV du foyer de l'acheteur, plus récent en premier. */
  suivis?: SuiviUsageAcheteur[];
}

export interface SuiviUsageAcheteur {
  id: string;
  date_suivi: string;
  categorie_suivi: 'utilisation' | 'incident';
  detail_utilisation: string | null;
  detail_incident: string | null;
  satisfaction_etoiles: number;
  sensibilisation_realisee: boolean;
  numero_serie: string | null;
  agent_nom: string | null;
}

export async function fetchAcheteurs(): Promise<AcheteurItem[]> {
  const response = await authenticatedFetch(`${API_BASE}/api/v1/acheteurs`, {
    headers: {
      'Content-Type': 'application/json',
      'x-channel': 'WEB',
    },
  });
  if (!response.ok) throw await readApiError(response);

  const payload = (await response.json()) as {
    data?: unknown;
  };
  if (!Array.isArray(payload.data)) {
    throw new Error('La réponse de la liste des acheteurs est invalide.');
  }
  return payload.data as AcheteurItem[];
}
