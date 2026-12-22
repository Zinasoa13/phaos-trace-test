import { authenticatedFetch } from './api-client';
import { fetchAvecDelai, lireReponseApi } from './mouvement-http';
import {
  enregistrerGestionnaireMouvement,
  executerOuMettreEnFile,
  type ResultatEnAttente,
} from './mouvement-sync.service';
import {
  filtrerElementsTraites,
  marquerElementsTraites,
} from '../database/offline-db';

import { API_BASE_URL as API_BASE } from './api-base';
import { ajouterFichierAuFormulaire } from './form-data-file';

export type MoyenPaiementVente = 'ESPECES' | 'ARGENT_MOBILE' | 'VIREMENT' | 'AUTRE';

export interface FichierFactureMobile {
  uri: string;
  name: string;
  type: string;
}

export interface MenageNonValideItem {
  id: string;
  nom_chef_menage?: string;
  anarana_sy_fanampiny_loham_pianakaviana?: string | null;
  nom?: string | null;
  telephone?: string | null;
  laharana_telefaonina?: string | null;
  fokontany?: string | null;
  region?: string | null;
  faritra?: string | null;
  village?: string | null;
  commune?: string | null;
  adresse?: string | null;
  nombre_personnes?: number | null;
  isan_ny_ao_an_trano?: number | null;
  statut_vente: 'NON_VALIDEE' | 'VALIDEE';
}

export interface RevendeurExistantItem {
  id: string;
  nom: string;
  telephone: string;
  adresse_village_fokontany: string;
  region: string;
  nombre_ventes: number;
  derniere_vente: string | null;
}

export interface CreateVenteRevendeurPayload {
  /** Revendeur existant sélectionné : aucun nouveau compte n'est créé. */
  revendeur_id?: string;
  nom_acheteur: string;
  telephone_acheteur: string;
  adresse_village_fokontany: string;
  region: string;
  produit_ids?: string[];
  numeros_serie?: string[];
  prix_unitaire: number;
  montant_total?: number;
  moyen_paiement?: MoyenPaiementVente;
  latitude: number;
  longitude: number;
  photos_urls?: string[];
}

export interface CreateVenteRevendeurResponse {
  vente: { id: string; montant_total: string };
  revendeur_cree_id: string;
  compte_cree: boolean;
  identifiant_telephone: string;
  code_pin_genere?: string;
  dolibarr_synchronise: boolean;
}

export interface CreateVenteMenageAgentPayload {
  menage_id: string;
  produit_ids?: string[];
  numeros_serie?: string[];
  qr_code_foyer?: string;
  prix_unitaire: number;
  montant_total?: number;
  moyen_paiement?: MoyenPaiementVente;
  latitude: number;
  longitude: number;
  region?: string;
  photos_urls?: string[];
  facture_paiement?: FichierFactureMobile | null;
}

export interface CreateVenteMenageRevendeurPayload {
  qr_code_foyer: string;
  nom_acheteur: string;
  telephone_acheteur: string;
  adresse_village_fokontany: string;
  region: string;
  taille_menage?: number;
  produit_ids?: string[];
  numeros_serie?: string[];
  prix_unitaire: number;
  montant_total?: number;
  moyen_paiement?: MoyenPaiementVente;
  latitude: number;
  longitude: number;
  photos_urls?: string[];
}

let menagesNonValidesCache: MenageNonValideItem[] = [];
let revendeursExistantsCache: RevendeurExistantItem[] = [];

async function filtrerMenagesTraites(
  menages: MenageNonValideItem[],
  reconcilierDisponibles = true,
): Promise<MenageNonValideItem[]> {
  return filtrerElementsTraites(
    'menage',
    menages,
    (menage) => menage.id,
    reconcilierDisponibles,
  );
}

async function marquerProduitsVendus(donnees: {
  produit_ids?: string[];
  numeros_serie?: string[];
  qr_code_foyer?: string;
}): Promise<void> {
  const qrCode = donnees.qr_code_foyer?.trim();
  await Promise.all([
    marquerElementsTraites('produit', donnees.produit_ids ?? [], 'synced'),
    marquerElementsTraites('numero_serie', donnees.numeros_serie ?? [], 'synced'),
    ...(qrCode
      ? [
          marquerElementsTraites('code_qr_value', [qrCode], 'synced'),
          marquerElementsTraites('numero_serie', [qrCode], 'synced'),
        ]
      : []),
  ]);
}

/** URI déjà stockée sur le serveur (et non un fichier local du téléphone). */
function estUrlServeur(uri: string): boolean {
  return uri.startsWith('/uploads/') || /^https?:\/\//i.test(uri);
}

/**
 * Téléverse les photos locales de la vente et renvoie leurs URL serveur, pour
 * qu'elles soient consultables dans l'historique des mouvements (web).
 */
async function televerserPhotosVente(photos: string[] | undefined): Promise<string[] | undefined> {
  if (!photos?.length) return photos;
  const locales = photos.filter((uri) => !estUrlServeur(uri));
  if (locales.length === 0) return photos;

  const formulaire = new FormData();
  for (const [index, uri] of locales.entries()) {
    await ajouterFichierAuFormulaire(formulaire, 'photos', {
      uri,
      name: `vente-photo-${Date.now()}-${index + 1}.jpg`,
      type: 'image/jpeg',
    });
  }
  const response = await fetchAvecDelai(`${API_BASE}/api/v1/ventes/photos`, {
    method: 'POST',
    headers: { 'x-channel': 'MOBILE' },
    body: formulaire,
  });
  const payload = await lireReponseApi(response, 'Envoi des photos impossible');
  const urls: string[] = (payload.data ?? payload)?.urls ?? [];
  return [...photos.filter(estUrlServeur), ...urls];
}

async function postVente<T>(path: string, body: unknown): Promise<T> {
  const response = await fetchAvecDelai(`${API_BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-channel': 'MOBILE',
    },
    body: JSON.stringify(body),
  });

  const payload = await lireReponseApi(response, 'Erreur serveur');
  return (payload.data ?? payload) as T;
}

async function postVenteAvecFacture<T>(
  path: string,
  payload: CreateVenteMenageAgentPayload,
): Promise<T> {
  const { facture_paiement: facture, ...champs } = payload;
  const formulaire = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) {
    if (valeur === undefined || valeur === null || valeur === '') continue;
    if (Array.isArray(valeur)) {
      formulaire.append(cle, JSON.stringify(valeur));
    } else {
      formulaire.append(cle, String(valeur));
    }
  }
  if (facture) {
    await ajouterFichierAuFormulaire(formulaire, 'facture_paiement', {
      uri: facture.uri,
      name: facture.name,
      type: facture.type,
    });
  }

  const response = await fetchAvecDelai(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'x-channel': 'MOBILE' },
    body: formulaire,
  });
  const payloadReponse = await lireReponseApi(response, 'Erreur serveur');
  return (payloadReponse.data ?? payloadReponse) as T;
}

/* Envois directs (utilisés aussi pour rejouer la file hors ligne). */

async function envoyerVenteRevendeur(
  payload: CreateVenteRevendeurPayload,
): Promise<CreateVenteRevendeurResponse> {
  const resultat = await postVente<CreateVenteRevendeurResponse>(
    '/api/v1/ventes/revendeur',
    { ...payload, photos_urls: await televerserPhotosVente(payload.photos_urls) },
  );
  await marquerProduitsVendus(payload);
  return resultat;
}

async function envoyerVenteMenageAgent(
  payload: CreateVenteMenageAgentPayload,
): Promise<unknown> {
  const resultat = await postVenteAvecFacture(
    '/api/v1/ventes/menage-agent',
    { ...payload, photos_urls: await televerserPhotosVente(payload.photos_urls) },
  );
  await Promise.all([
    marquerElementsTraites('menage', [payload.menage_id], 'synced'),
    marquerProduitsVendus(payload),
  ]);
  return resultat;
}

async function envoyerVenteMenageRevendeur(
  payload: CreateVenteMenageRevendeurPayload,
): Promise<unknown> {
  const resultat = await postVente(
    '/api/v1/ventes/menage-revendeur',
    { ...payload, photos_urls: await televerserPhotosVente(payload.photos_urls) },
  );
  await marquerProduitsVendus(payload);
  return resultat;
}

/** Éléments à masquer des listes tant que la vente n'est pas synchronisée. */
function elementsVendus(donnees: {
  menage_id?: string;
  produit_ids?: string[];
  numeros_serie?: string[];
  qr_code_foyer?: string;
}) {
  const qrCode = donnees.qr_code_foyer?.trim();
  return [
    ...(donnees.menage_id ? [{ type: 'menage' as const, ids: [donnees.menage_id] }] : []),
    { type: 'produit' as const, ids: donnees.produit_ids ?? [] },
    {
      type: 'numero_serie' as const,
      ids: [...(donnees.numeros_serie ?? []), ...(qrCode ? [qrCode] : [])],
    },
    ...(qrCode ? [{ type: 'code_qr_value' as const, ids: [qrCode] }] : []),
  ];
}

enregistrerGestionnaireMouvement('VENTE_REVENDEUR', {
  envoyer: envoyerVenteRevendeur,
  elementsTraites: elementsVendus,
});
enregistrerGestionnaireMouvement('VENTE_MENAGE_AGENT', {
  envoyer: envoyerVenteMenageAgent,
  elementsTraites: elementsVendus,
});
enregistrerGestionnaireMouvement('VENTE_MENAGE_REVENDEUR', {
  envoyer: envoyerVenteMenageRevendeur,
  elementsTraites: elementsVendus,
});

export const ventesApi = {
  /** Revendeurs déjà enregistrés en base, sélectionnables pour une nouvelle vente. */
  async listerRevendeursExistants(): Promise<RevendeurExistantItem[]> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE}/api/v1/ventes/revendeurs`,
        { headers: { 'x-channel': 'MOBILE' } },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          payload.message ||
            `Erreur chargement revendeurs (${response.status}).`,
        );
      }
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.data)
          ? payload.data
          : [];
      revendeursExistantsCache = list as RevendeurExistantItem[];
      return revendeursExistantsCache;
    } catch (err) {
      // Hors ligne : on garde la dernière liste connue.
      if (revendeursExistantsCache.length > 0) return revendeursExistantsCache;
      throw err;
    }
  },

  async listerMenagesNonValides(): Promise<MenageNonValideItem[]> {
    try {
      const response = await authenticatedFetch(
        `${API_BASE}/api/v1/ventes/menages-non-valides`,
        {
          headers: { 'x-channel': 'MOBILE' },
        },
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          payload.message || `Erreur chargement ménages (${response.status}).`,
        );
      }
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.data)
          ? payload.data
          : [];
      menagesNonValidesCache = list as MenageNonValideItem[];
      return filtrerMenagesTraites(menagesNonValidesCache);
    } catch (err) {
      if (menagesNonValidesCache.length > 0) {
        return filtrerMenagesTraites(menagesNonValidesCache, false);
      }
      throw err;
    }
  },

  /**
   * Vente à un revendeur. Un nouveau revendeur exige la création d'un compte et
   * l'affichage immédiat de son code PIN : seule la vente à un revendeur déjà
   * enregistré peut donc être mise en attente hors ligne.
   */
  async creerVenteRevendeur(
    payload: CreateVenteRevendeurPayload,
  ): Promise<CreateVenteRevendeurResponse | ResultatEnAttente> {
    if (!payload.revendeur_id) return envoyerVenteRevendeur(payload);
    return executerOuMettreEnFile<CreateVenteRevendeurResponse>('VENTE_REVENDEUR', payload);
  },

  async creerVenteMenageAgent(
    payload: CreateVenteMenageAgentPayload,
  ): Promise<unknown | ResultatEnAttente> {
    return executerOuMettreEnFile('VENTE_MENAGE_AGENT', payload);
  },

  async creerVenteMenageRevendeur(
    payload: CreateVenteMenageRevendeurPayload,
  ): Promise<unknown | ResultatEnAttente> {
    return executerOuMettreEnFile('VENTE_MENAGE_REVENDEUR', payload);
  },
};
