import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type StatutGarantie = 'active' | 'expiree';

export interface GarantieItem {
  id: string;
  produit_id: string;
  beneficiaire_id?: string | null;
  utilisateur_id?: string | null;
  date_activation: string;
  date_expiration: string;
  statut: StatutGarantie;
  pourcentage_restant: number;
  produit?: {
    id: string;
    numero_serie: string;
    modele?: string;
    statut_stock?: string;
  };
  beneficiaire?: {
    id: string;
    nom_chef_menage?: string;
    anarana_sy_fanampiny_loham_pianakaviana?: string | null;
    nom?: string | null;
    telephone?: string | null;
  } | null;
  utilisateur?: {
    id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
  } | null;
}

export const warrantyService = {
  async listerGaranties(): Promise<GarantieItem[]> {
    const response = await authenticatedFetch(`${API_BASE}/api/v1/garanties`, {
      headers: {
        'Content-Type': 'application/json',
        'x-channel': 'WEB',
      },
    });
    if (!response.ok) {
      throw await readApiError(response);
    }
    const payload = (await response.json().catch(() => ({}))) as {
      data?: GarantieItem[];
    };
    return Array.isArray(payload.data) ? payload.data : [];
  },
};
