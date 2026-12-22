import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type TypeMouvement =
  | 'ENTREE'
  | 'ACTIVATION_QR'
  | 'VENTE'
  | 'DISTRIBUTION'
  | 'RETOUR'
  | 'REBUT'
  | 'SUIVI_USAGE'
  | 'GARANTIE';

export interface MouvementHistorique {
  type: TypeMouvement;
  sous_type: string | null;
  source_id: string;
  date_mouvement: string | null;
  produit_id: string | null;
  numero_serie: string | null;
  modele: string | null;
  code_lot: string | null;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  menage_id: string | null;
  menage_nom: string | null;
  revendeur_id: string | null;
  revendeur_nom: string | null;
  revendeur_telephone: string | null;
  acheteur_nom: string | null;
  acheteur_telephone: string | null;
  acheteur_adresse: string | null;
  agent_id: string | null;
  agent_nom: string | null;
  entrepot_id: string | null;
  entrepot_nom: string | null;
  distribution_id: string | null;
  projet_id: string | null;
  projet_titre: string | null;
  region: string | null;
  motif: string | null;
  details: string | null;
  montant: number | null;
}

export interface HistoriqueReponse {
  items: MouvementHistorique[];
  total: number;
  page: number;
  limit: number;
  compteurs: Record<TypeMouvement, number>;
  perimetre: 'GLOBAL' | 'ENTREPRISE' | 'INSTITUTION';
}

export interface FiltresHistorique {
  type?: TypeMouvement | '';
  search?: string;
  date_debut?: string;
  date_fin?: string;
  page?: number;
  limit?: number;
}

export interface RevendeurHistorique {
  id: string;
  nom: string | null;
  telephone: string | null;
  approvisionnements: number;
  ventes_finales: number;
  produits: number;
  acheteurs: number;
  regions: string[];
  premier_mouvement: string | null;
  dernier_mouvement: string | null;
  /** Produits (du périmètre) encore en stock chez le revendeur. */
  stock: number;
  produits_stock: Array<{
    produit_id: string;
    numero_serie: string;
    statut: 'EN_STOCK_CHEZ_REVENDEUR' | 'VENDU';
    date_cession: string;
    date_vente_finale: string | null;
  }>;
}

const ENTETES = { 'Content-Type': 'application/json', 'x-channel': 'WEB' };

function parametres(filtres: FiltresHistorique): URLSearchParams {
  const params = new URLSearchParams();
  if (filtres.type) params.set('type', filtres.type);
  if (filtres.search?.trim()) params.set('search', filtres.search.trim());
  if (filtres.date_debut) params.set('date_debut', filtres.date_debut);
  if (filtres.date_fin) params.set('date_fin', filtres.date_fin);
  return params;
}

/** Télécharge l'historique filtré au format CSV (périmètre du compte). */
export async function telechargerHistoriqueCsv(
  filtres: FiltresHistorique = {},
): Promise<void> {
  const qs = parametres(filtres).toString();
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/historique/export${qs ? `?${qs}` : ''}`,
    { headers: { 'x-channel': 'WEB' } },
  );
  if (!res.ok) throw await readApiError(res);
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const nom =
    /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'historique-mouvements.csv';
  const url = URL.createObjectURL(await res.blob());
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function fetchHistorique(
  filtres: FiltresHistorique = {},
): Promise<HistoriqueReponse> {
  const params = parametres(filtres);
  if (filtres.page) params.set('page', String(filtres.page));
  if (filtres.limit) params.set('limit', String(filtres.limit));
  const qs = params.toString();

  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/historique${qs ? `?${qs}` : ''}`,
    { headers: ENTETES },
  );
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data: HistoriqueReponse };
  return body.data;
}

export async function fetchRevendeursHistorique(): Promise<RevendeurHistorique[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/historique/revendeurs`, {
    headers: ENTETES,
  });
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data?: RevendeurHistorique[] };
  return (body.data ?? []).map((revendeur) => ({
    ...revendeur,
    stock: revendeur.stock ?? 0,
    produits_stock: revendeur.produits_stock ?? [],
  }));
}
