import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type StatutAbonnement = 'actif' | 'expire' | 'suspendu';

export interface SubscriptionUserOrganization {
  id: string;
  name: string;
  code?: string;
  type?: string;
}

export interface SubscriptionUserMeta {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  dolibarrTiersId?: string | null;
  role: string | null;
  organization: SubscriptionUserOrganization | null;
}

export interface SubscriptionAdminItem {
  id: string;
  utilisateur_id: string;
  statut: StatutAbonnement;
  date_debut: string;
  date_expiration: string;
  pourcentage_restant: number;
  jours_restants: number;
  date_creation: string;
  date_mise_a_jour: string;
  utilisateur: SubscriptionUserMeta | null;
}

export interface MySubscriptionStatus {
  id?: string;
  est_soumis_abonnement: boolean;
  est_actif: boolean;
  statut: StatutAbonnement;
  pourcentage_restant: number;
  jours_restants: number;
  date_debut: string | null;
  date_expiration: string | null;
}

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

/**
 * Service API client pour la section ABONNEMENT du Superadmin (Tâche 1.5).
 * Consomme GET /api/v1/abonnements et POST /api/v1/abonnements/:id/reactiver
 * avec propagation explicite de ApiError (body.message).
 */
export const subscriptionsService = {
  async getAbonnements(statut?: StatutAbonnement): Promise<SubscriptionAdminItem[]> {
    const query = statut ? `?statut=${encodeURIComponent(statut)}` : '';
    const res = await authenticatedFetch(`${API_BASE}/api/v1/abonnements${query}`, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!res.ok) {
      throw await readApiError(res);
    }

    const body = await res.json();
    if (Array.isArray(body)) {
      return body as SubscriptionAdminItem[];
    }
    return Array.isArray(body?.data) ? (body.data as SubscriptionAdminItem[]) : [];
  },

  async reactiverAbonnement(id: string): Promise<SubscriptionAdminItem> {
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
    return (body?.data ?? body) as SubscriptionAdminItem;
  },

  async getMonAbonnement(): Promise<MySubscriptionStatus> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/abonnements/me`, {
      method: 'GET',
      headers: getHeaders(),
    });

    if (!res.ok) {
      throw await readApiError(res);
    }

    const body = await res.json();
    return (body?.data ?? body) as MySubscriptionStatus;
  },
};

export const getAbonnements = subscriptionsService.getAbonnements.bind(subscriptionsService);
export const reactiverAbonnement = subscriptionsService.reactiverAbonnement.bind(subscriptionsService);
export const getMonAbonnement = subscriptionsService.getMonAbonnement.bind(subscriptionsService);
