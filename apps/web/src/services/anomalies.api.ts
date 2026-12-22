import { authenticatedFetch, readApiError } from './api-client';
import type {
  CouleurAlerte,
  NiveauGravite,
  StatutAlerte,
} from './alertes.api';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface AnomalieItem {
  id: string;
  type_anomalie: string;
  gravite: 'faible' | 'moyenne' | 'grave';
  niveau_gravite: NiveauGravite;
  couleur: CouleurAlerte;
  statut: StatutAlerte;
  description: string;
  date_detection: string;
  traitee_le?: string | null;
  numero_serie?: string;
  produit_id?: string;
  code_qr_id?: string;
  /** Objet concerné (VENTE, DISTRIBUTION…, ou MENAGE pour les données ménage). */
  mouvement_id?: string | null;
  mouvement_type?: string | null;
  metadata?: Record<string, unknown>;
}

function headers(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

export const anomaliesApi = {
  async listerActives(): Promise<AnomalieItem[]> {
    const response = await authenticatedFetch(`${API_BASE}/api/v1/anomalies`, {
      headers: headers(),
    });
    if (!response.ok) throw await readApiError(response);
    const payload = (await response.json()) as { data?: AnomalieItem[] };
    return Array.isArray(payload.data) ? payload.data : [];
  },

  async traiter(id: string): Promise<AnomalieItem> {
    const response = await authenticatedFetch(
      `${API_BASE}/api/v1/anomalies/${encodeURIComponent(id)}/traiter`,
      {
        method: 'PATCH',
        headers: headers(),
      },
    );
    if (!response.ok) throw await readApiError(response);
    const payload = (await response.json()) as { data?: AnomalieItem };
    if (!payload.data) throw new Error('Réponse invalide lors du traitement de l’anomalie.');
    return payload.data;
  },
};
