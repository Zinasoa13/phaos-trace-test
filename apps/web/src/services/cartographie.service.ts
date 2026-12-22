import { authenticatedFetch, readApiError } from './api-client';
import type {
  DonneesCartographie,
  FiltresCartographie,
} from '../types/cartographie.types';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

/** Construit la query string à partir des filtres non vides. */
function construireQuery(filtres: FiltresCartographie): string {
  const params = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(filtres)) {
    if (
      typeof valeur === 'string' &&
      valeur.trim() &&
      !(cle === 'periode' && valeur.trim().toUpperCase() === 'ALL')
    ) {
      params.set(cle, valeur.trim());
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

/**
 * Charge les données cartographiques réelles (ménages par région et
 * mouvements géolocalisés) depuis l'API PHAOS TRACE.
 */
export async function obtenirDonneesCartographie(
  filtres: FiltresCartographie = {},
): Promise<DonneesCartographie> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/cartographie/donnees${construireQuery(filtres)}`,
    { method: 'GET', cache: 'no-store' },
  );

  if (!res.ok) throw await readApiError(res);

  const body = (await res.json()) as
    | DonneesCartographie
    | { success?: boolean; data?: DonneesCartographie };

  if (body && typeof body === 'object' && 'data' in body && body.data) {
    return body.data;
  }
  return body as DonneesCartographie;
}

export const cartographieService = {
  obtenirDonnees: obtenirDonneesCartographie,
};
