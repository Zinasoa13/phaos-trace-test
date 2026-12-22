import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type StatutAbonnement = 'actif' | 'expire' | 'suspendu';

export interface AbonnementUtilisateurMeta {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  dolibarrTiersId?: string | null;
  role: string | null;
  organization: {
    id: string;
    name: string;
    code?: string;
    type?: string;
  } | null;
}

export interface AbonnementItem {
  id: string;
  utilisateur_id: string;
  statut: StatutAbonnement;
  date_debut: string;
  date_expiration: string;
  pourcentage_restant: number;
  jours_restants: number;
  date_creation: string;
  date_mise_a_jour: string;
  utilisateur: AbonnementUtilisateurMeta | null;
}

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

/**
 * Service client Web d'administration des abonnements (Tâche 1.3).
 */
export const abonnementsService = {
  /**
   * Récupère la liste des abonnements clients enrichis (GET /api/v1/abonnements).
   */
  async getAbonnements(statut?: StatutAbonnement): Promise<AbonnementItem[]> {
    const query = statut ? `?statut=${encodeURIComponent(statut)}` : '';
    const res = await authenticatedFetch(`${API_BASE}/api/v1/abonnements${query}`, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!res.ok) {
      throw await readApiError(res);
    }

    const body = await res.json();
    if (Array.isArray(body)) return body;
    return Array.isArray(body?.data) ? body.data : [];
  },

  /**
   * Réactive un abonnement pour une nouvelle durée de 30 jours à compter d'aujourd'hui
   * (POST /api/v1/abonnements/:id/reactiver).
   */
  async reactiverAbonnement(id: string): Promise<AbonnementItem> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/abonnements/${encodeURIComponent(id)}/reactiver`,
      {
        method: 'POST',
        headers: getHeaders(),
      },
    );

    if (!res.ok) {
      throw await readApiError(res);
    }

    const body = await res.json();
    return (body?.data ?? body) as AbonnementItem;
  },
};

export const getAbonnements = abonnementsService.getAbonnements.bind(abonnementsService);
export const reactiverAbonnement = abonnementsService.reactiverAbonnement.bind(abonnementsService);
