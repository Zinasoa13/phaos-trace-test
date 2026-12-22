import { authenticatedFetch, readApiError } from './api-client';
import type { PersistedMenageItem } from './imports.api';
import type { SuiviUsageResume } from '../components/suivi/suiviUsage.utils';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type CanalMenage = 'non-définis' | 'vente' | 'distribution';

export interface MenageItem extends PersistedMenageItem {
  canal: CanalMenage;
  /** Entreprise : suivis d'usage des foyers de ses lots (plus récent d'abord). */
  suivis?: SuiviUsageResume[];
}

export interface CompteursSuiviMenages {
  menages_suivis: number;
  jamais_suivis: number;
  incidents: number;
  satisfaction_moyenne: number | null;
}

export interface MenagesFiltrageReponse {
  items: MenageItem[];
  total: number;
  page: number;
  limit: number;
  compteurs: {
    total: number;
    vente: number;
    distribution: number;
    non_defini: number;
  };
  compteurs_suivi?: CompteursSuiviMenages;
}

export interface FiltresMenages {
  region?: string;
  canal?: Exclude<CanalMenage, 'non-définis'> | '';
  lot?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function fetchMenages(
  filtres: FiltresMenages = {},
): Promise<MenagesFiltrageReponse> {
  const params = new URLSearchParams();
  if (filtres.region?.trim()) params.set('region', filtres.region.trim());
  if (filtres.canal) params.set('canal', filtres.canal);
  if (filtres.lot?.trim()) params.set('lot', filtres.lot.trim());
  if (filtres.search?.trim()) params.set('search', filtres.search.trim());
  if (filtres.page) params.set('page', String(filtres.page));
  if (filtres.limit) params.set('limit', String(filtres.limit));

  const qs = params.toString();
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/menages${qs ? `?${qs}` : ''}`,
    {
      headers: {
        'Content-Type': 'application/json',
        'x-channel': 'WEB',
      },
    },
  );
  if (!res.ok) {
    throw await readApiError(res);
  }
  const body = (await res.json()) as { data?: MenagesFiltrageReponse };
  return (
    body.data ?? {
      items: [],
      total: 0,
      page: 1,
      limit: 500,
      compteurs: {
        total: 0,
        vente: 0,
        distribution: 0,
        non_defini: 0,
      },
    }
  );
}

/** Taille d'une page lors du chargement complet (max accepté par l'API : 2000). */
const TAILLE_PAGE_CHARGEMENT_COMPLET = 1000;

/**
 * Charge TOUS les ménages correspondant aux filtres, page par page : le tableau
 * pagine et filtre (sexe, suivi) côté navigateur, il lui faut donc la liste
 * entière et pas seulement la première page renvoyée par l'API.
 */
export async function fetchTousMenages(
  filtres: Omit<FiltresMenages, 'page' | 'limit'> = {},
): Promise<MenagesFiltrageReponse> {
  const premiere = await fetchMenages({
    ...filtres,
    page: 1,
    limit: TAILLE_PAGE_CHARGEMENT_COMPLET,
  });
  const items = [...premiere.items];
  const nbPages = Math.ceil(premiere.total / TAILLE_PAGE_CHARGEMENT_COMPLET);
  for (let page = 2; page <= nbPages; page += 1) {
    const suite = await fetchMenages({
      ...filtres,
      page,
      limit: TAILLE_PAGE_CHARGEMENT_COMPLET,
    });
    if (suite.items.length === 0) break;
    items.push(...suite.items);
  }
  // Une même ligne peut glisser d'une page à l'autre si un import a lieu pendant
  // le chargement : on dédoublonne par identifiant.
  const vus = new Set<string>();
  const uniques = items.filter((m) => (vus.has(m.id) ? false : (vus.add(m.id), true)));
  return { ...premiere, items: uniques, page: 1, limit: uniques.length };
}

/**
 * Télécharge l'export Excel des ménages (mêmes filtres serveur que la liste :
 * région, canal, lot, recherche), type de foyer compris.
 */
export async function exportMenagesExcel(
  filtres: Omit<FiltresMenages, 'page' | 'limit'> = {},
): Promise<void> {
  const params = new URLSearchParams();
  if (filtres.region?.trim()) params.set('region', filtres.region.trim());
  if (filtres.canal) params.set('canal', filtres.canal);
  if (filtres.lot?.trim()) params.set('lot', filtres.lot.trim());
  if (filtres.search?.trim()) params.set('search', filtres.search.trim());
  const qs = params.toString();
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/menages/export${qs ? `?${qs}` : ''}`,
    { headers: { 'x-channel': 'WEB' } },
  );
  if (!res.ok) throw await readApiError(res);
  const nom =
    /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ??
    'menages.xlsx';
  const url = URL.createObjectURL(await res.blob());
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}

/** Champs modifiables d'un ménage (colonnes du tableau). '' ou null efface. */
export interface MiseAJourMenage {
  numero_ordre?: string | null;
  anarana_sy_fanampiny_loham_pianakaviana?: string | null;
  lahy_vavy?: string | null;
  faritra?: string | null;
  distrika?: string | null;
  kaominina?: string | null;
  fokontany?: string | null;
  asa_fanao?: string | null;
  type_foyer?: string | null;
  laharan_ny_karapanondro?: string | null;
  laharana_telefaonina?: string | null;
  adiresy_mazava?: string | null;
  isan_ny_ao_an_trano?: number | null;
  lehibe?: number | null;
  ankizy?: number | null;
  sonia?: string | null;
}

/** Superadmin : modifie un ménage (les anomalies sont recalculées côté serveur). */
export async function updateMenage(id: string, donnees: MiseAJourMenage): Promise<MenageItem> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/menages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
    body: JSON.stringify(donnees),
  });
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data: MenageItem };
  return body.data;
}

/** Superadmin : supprime un ménage sans historique. */
export async function deleteMenage(id: string): Promise<void> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/menages/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'x-channel': 'WEB' },
  });
  if (!res.ok) throw await readApiError(res);
}
