import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface MouvementSavSuivi {
  type: 'RETOUR' | 'REBUT';
  produit_id: string;
  date: string;
  motif: string;
  entrepot: string | null;
  region: string | null;
}

export interface FicheSuiviUsage {
  id: string;
  date_suivi: string;
  date_creation: string;
  sensibilisation_realisee: boolean;
  categorie_suivi: 'utilisation' | 'incident' | string;
  detail_utilisation: string | null;
  detail_incident: string | null;
  satisfaction_etoiles: number;
  latitude: number;
  longitude: number;
  produit: {
    id: string;
    numero_serie: string | null;
    modele: string | null;
    statut_stock: string | null;
  };
  menage: {
    id: string | null;
    identifiant_saisi: string;
    nom: string;
    numero_serie: string | null;
    telephone: string | null;
    region: string | null;
    commune: string | null;
    fokontany: string | null;
    projet: string | null;
  };
  agent: { id: string; nom: string | null; telephone: string | null };
  garantie: {
    statut: 'actif' | 'expiree' | 'desactivee';
    pourcentage_restant: number;
    date_activation: string;
    date_expiration: string;
    motif_desactivation?: 'rebut' | 'retour' | null;
  } | null;
  mouvements_sav: MouvementSavSuivi[];
}

/** Suivis d'usage des ménages des projets du ministère connecté. */
export async function fetchSuivisUsageMinistere(): Promise<FicheSuiviUsage[]> {
  const response = await authenticatedFetch(
    `${API_BASE}/api/v1/sav/suivi-usage/ministere`,
    { headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' } },
  );
  if (!response.ok) throw await readApiError(response);
  const body = (await response.json()) as { data?: FicheSuiviUsage[] };
  return body.data ?? [];
}
