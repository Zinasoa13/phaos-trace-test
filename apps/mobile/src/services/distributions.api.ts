import { produitsApi, type Produit } from "./produits.api";
import { authenticatedFetch } from "./api-client";
import { authStorage } from "./auth.storage";
import type { PhotoPreuveItem } from "../components/CameraPreuveModal";
import { compresserImages } from "../utils/imageCompression";
import {
  filtrerElementsTraites,
  marquerElementsTraites,
  supprimerElementsTraites,
} from "../database/offline-db";
import {
  envoyerDistributionDirectement,
  ErreurTransportDistribution,
  mettreEnFileDistribution,
} from "./distribution-sync.service";
import { extraireNumeroSerieDuQr } from "./qr-payload";

import { API_BASE_URL as API_BASE } from "./api-base";

function messageErreurRequete(response: Response, ressource: string): string {
  if (response.status === 401) {
    return "Session expirée ou invalide. Reconnectez-vous avant de continuer.";
  }
  if (response.status === 403) {
    return "Accès refusé. Vérifiez vos droits ou l’état de votre abonnement.";
  }
  return `Impossible de charger ${ressource} (${response.status}).`;
}

export interface ProjetMobileOption {
  id: string;
  nom?: string;
  titre: string;
  regions?: string[];
  nom_bailleur?: string | null;
  nom_ministere?: string | null;
  bailleur?: { id: string; name: string } | null;
  ministere?: { id: string; name: string } | null;
}

export interface ProduitDistributionMobileOption {
  id: string;
  numero_serie: string;
  modele: string;
  codeQr: { id: string; code: string } | null;
}

export interface MenageMobileOption {
  id: string;
  nom_chef_menage: string;
  nom_complet: string;
  cin: string | null;
  telephone: string | null;
  numero_serie: string | null;
  region: string | null;
  district: string | null;
  commune: string | null;
  localite: string | null;
  adresse: string | null;
  nombre_personnes: number | null;
  nombre_adultes: number | null;
  nombre_enfants: number | null;
  projet_id: string | null;
  distribution_id: string | null;
  achat_validee: boolean;
  projet?: { id: string; titre: string } | null;
  distribution?: { id: string; nom_projet: string | null } | null;
}

export type CanalDistribution = "gratuit" | "subventionne";
export type StatutPaiementDistribution =
  "non_applicable" | "en_attente" | "paye";

export interface CreationDistribution {
  produit_id: string;
  projet_id: string;
  menage_id: string;
  canal: CanalDistribution;
  prix?: number;
  statut_paiement: StatutPaiementDistribution;
  latitude: number;
  longitude: number;
  precision_gps?: number;
  date_capture_appareil: string;
  photos: PhotoPreuveItem[];
  facture_paiement?: {
    uri: string;
    name: string;
    type: string;
  } | null;
}

export interface ResultatCreationDistribution {
  id: string;
  message?: string;
  enAttenteSync?: boolean;
  statut_sync?: "en_attente" | "synchronisee";
  [cle: string]: unknown;
}

export const distributionsApi = {
  async listerProjets(): Promise<ProjetMobileOption[]> {
    const token = await authStorage.getAccessToken();
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/distributions/projets-disponibles`,
      {
        headers: {
          "x-channel": "MOBILE",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );
    if (!res.ok) {
      throw new Error(messageErreurRequete(res, "les projets"));
    }
    const body: unknown = await res.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("data" in body) ||
      !Array.isArray(body.data)
    ) {
      throw new Error("Réponse invalide lors du chargement des projets.");
    }
    return (body.data as ProjetMobileOption[]).map((projet) => ({
      ...projet,
      titre: projet.titre || projet.nom || "Projet sans titre",
    }));
  },

  async listerProduitsDisponibles(): Promise<
    ProduitDistributionMobileOption[]
  > {
    const token = await authStorage.getAccessToken();
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/distributions/produits-disponibles`,
      {
        headers: {
          "x-channel": "MOBILE",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );
    if (!res.ok) {
      throw new Error(messageErreurRequete(res, "les foyers disponibles"));
    }
    const body: unknown = await res.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("data" in body) ||
      !Array.isArray(body.data)
    ) {
      throw new Error("Réponse invalide lors du chargement des foyers.");
    }
    return filtrerElementsTraites(
      "produit",
      body.data as ProduitDistributionMobileOption[],
      (produit) => produit.id,
    );
  },

  async listerMenages(): Promise<MenageMobileOption[]> {
    const token = await authStorage.getAccessToken();
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/distributions/menages-disponibles`,
      {
        headers: {
          "x-channel": "MOBILE",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
    );
    if (!res.ok) {
      throw new Error(messageErreurRequete(res, "les ménages"));
    }
    const body: unknown = await res.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("data" in body) ||
      !Array.isArray(body.data)
    ) {
      throw new Error("Réponse invalide lors du chargement des ménages.");
    }
    return filtrerElementsTraites(
      "menage",
      body.data as MenageMobileOption[],
      (menage) => menage.id,
    );
  },

  async resoudreProduit(
    codeQrOuReference: string,
    disponibleUniquement = false,
  ): Promise<Produit> {
    const code = codeQrOuReference.trim();
    if (!code) throw new Error("Scannez ou saisissez un code produit.");

    const numeroSerie = extraireNumeroSerieDuQr(code);
    const estUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        code,
      );
    const modeRecherche =
      numeroSerie || (!estUuid && !/^QR-/i.test(code))
        ? "numero_serie"
        : undefined;
    const produits = await produitsApi.rechercher(
      numeroSerie ?? code,
      modeRecherche,
      disponibleUniquement,
    );
    const produitExact = produits.find(
      (produit) =>
        produit.numero_serie.toLowerCase() ===
          (numeroSerie ?? code).toLowerCase() || produit.codeQr?.code === code,
    );
    if (produitExact) return produitExact;
    if (produits.length === 1) return produits[0];
    if (produits.length > 1)
      throw new Error(
        "Le code correspond à plusieurs produits. Scannez le QR code de nouveau.",
      );
    throw new Error("Produit non trouvé");
  },

  async creer(
    donnees: CreationDistribution,
  ): Promise<ResultatCreationDistribution> {
    const photosCompressees = donnees.photos.length > 0
      ? await compresserImages(donnees.photos)
      : [];
    const soumission = { ...donnees, photos: photosCompressees };
    await Promise.all([
      marquerElementsTraites("produit", [donnees.produit_id], "pending"),
      marquerElementsTraites("menage", [donnees.menage_id], "pending"),
    ]);
    try {
      const resultat = await envoyerDistributionDirectement(soumission);
      return { ...resultat, enAttenteSync: false, statut_sync: "synchronisee" };
    } catch (error) {
      if (!(error instanceof ErreurTransportDistribution)) {
        await Promise.all([
          supprimerElementsTraites("produit", [donnees.produit_id], "pending"),
          supprimerElementsTraites("menage", [donnees.menage_id], "pending"),
        ]);
        throw error;
      }
      let id: string;
      try {
        id = await mettreEnFileDistribution(soumission);
      } catch (queueError) {
        await Promise.all([
          supprimerElementsTraites("produit", [donnees.produit_id], "pending"),
          supprimerElementsTraites("menage", [donnees.menage_id], "pending"),
        ]);
        throw queueError;
      }
      const detail =
        error instanceof Error && error.message ? ` (${error.message})` : "";
      return {
        id,
        enAttenteSync: true,
        statut_sync: "en_attente",
        message: `Réseau indisponible${detail} : distribution enregistrée localement pour envoi ultérieur.`,
      };
    }
  },

  async creerDistribution(
    donnees: CreationDistribution,
  ): Promise<ResultatCreationDistribution> {
    return this.creer(donnees);
  },
};
