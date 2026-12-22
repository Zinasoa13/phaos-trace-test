import { authenticatedFetch, readApiError } from './api-client';
import { nettoyerPayload, type UpdateUserPayload, type UtilisateurDto } from './users.service';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

const headers: HeadersInit = {
  'Content-Type': 'application/json',
  'x-channel': 'WEB',
};

export interface ProduitStockRevendeurDto {
  produit_id: string;
  numero_serie: string;
  statut: 'EN_STOCK_CHEZ_REVENDEUR' | 'VENDU';
  date_cession: string;
  date_vente_finale: string | null;
}

export interface RevendeurDto extends UtilisateurDto {
  /** Nombre de produits encore en stock chez le revendeur. */
  stock: number;
  produits_stock: ProduitStockRevendeurDto[];
}

export async function getRevendeurs(): Promise<RevendeurDto[]> {
  const response = await authenticatedFetch(`${API_BASE}/api/v1/revendeurs`, {
    method: 'GET',
    headers,
  });
  if (!response.ok) throw await readApiError(response);
  const body = (await response.json()) as { data: RevendeurDto[] };
  return body.data.map((revendeur) => ({
    ...revendeur,
    stock: revendeur.stock ?? 0,
    produits_stock: revendeur.produits_stock ?? [],
  }));
}

export async function updateRevendeur(
  id: string,
  payload: UpdateUserPayload,
): Promise<UtilisateurDto> {
  const response = await authenticatedFetch(
    `${API_BASE}/api/v1/revendeurs/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify(nettoyerPayload(payload as unknown as Record<string, unknown>)),
    },
  );
  if (!response.ok) throw await readApiError(response);
  const body = (await response.json()) as { data: UtilisateurDto };
  return body.data;
}
