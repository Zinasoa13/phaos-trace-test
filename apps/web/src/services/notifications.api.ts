import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const URL_NOTIFICATIONS = `${API_BASE}/api/v1/notifications`;

export type NiveauNotification = 'critique' | 'importante' | 'info' | 'succes';
export type FiltreNotifications = 'toutes' | 'non_lues' | 'lues';

export interface NotificationItem {
  id: string;
  type: string;
  niveau: NiveauNotification;
  titre: string;
  message: string;
  lien: string | null;
  metadata: Record<string, unknown> | null;
  lue_le: string | null;
  date_creation: string;
}

export interface ListeNotifications {
  notifications: NotificationItem[];
  non_lues: number;
}

async function appeler<T>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await authenticatedFetch(url, init);
  if (!response.ok) throw await readApiError(response);
  const body = (await response.json()) as { data: T };
  return body.data;
}

export const notificationsApi = {
  lister(filtre: FiltreNotifications = 'toutes', limite = 50): Promise<ListeNotifications> {
    const params = new URLSearchParams({ filtre, limite: String(limite) });
    return appeler<ListeNotifications>(`${URL_NOTIFICATIONS}?${params.toString()}`);
  },

  marquerLue(id: string): Promise<NotificationItem> {
    return appeler<NotificationItem>(`${URL_NOTIFICATIONS}/${encodeURIComponent(id)}/lue`, { method: 'PATCH' });
  },

  marquerToutesLues(): Promise<{ total: number }> {
    return appeler<{ total: number }>(`${URL_NOTIFICATIONS}/lire-tout`, { method: 'PATCH' });
  },

  toutEffacer(): Promise<{ total: number }> {
    return appeler<{ total: number }>(URL_NOTIFICATIONS, { method: 'DELETE' });
  },
};
