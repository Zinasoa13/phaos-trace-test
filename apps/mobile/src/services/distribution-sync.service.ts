import { authenticatedFetch } from './api-client';
import { ajouterFichierAuFormulaire } from './form-data-file';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { authStorage } from './auth.storage';
import {
  ajouterDistributionEnFile,
  compterDistributionsEnAttente,
  marquerElementsTraites,
  incrementerTentativeDistribution,
  listerDistributionsEnAttente,
  supprimerDistributionDeLaFile,
} from '../database/offline-db';
import type { CreationDistribution, ResultatCreationDistribution } from './distributions.api';

import {
  API_BASE_URL,
  baseApiActive,
  detecterBaseApi,
  invaliderBaseApi,
} from './api-base';
const REPERTOIRE_FILE = `${FileSystem.documentDirectory || ''}distribution-queue/`;
const DELAI_REQUETE_API_MS = 120_000;

export interface DistributionSyncStatus {
  enLigne: boolean | null;
  enAttente: number;
  synchronisationEnCours: boolean;
  dernierErreur?: string | null;
}

type PhotoLocale = CreationDistribution['photos'][number];
type FactureLocale = NonNullable<CreationDistribution['facture_paiement']>;
type PayloadDistribution = Omit<CreationDistribution, 'photos' | 'facture_paiement'> & {
  photos: PhotoLocale[];
  facture_paiement?: FactureLocale | null;
};
type Listener = (status: DistributionSyncStatus) => void;

const listeners = new Set<Listener>();
let etat: DistributionSyncStatus = { enLigne: null, enAttente: 0, synchronisationEnCours: false, dernierErreur: null };
let unsubscribeNetInfo: (() => void) | undefined;
let unsubscribeAppState: { remove: () => void } | undefined;
let syncTimer: ReturnType<typeof setInterval> | undefined;
let synchronisationActive = false;
let notificationDemarree = false;

export class ErreurTransportDistribution extends Error {
  constructor(message = 'Connexion réseau indisponible.') {
    super(message);
    this.name = 'ErreurTransportDistribution';
  }
}

class ErreurHttpDistribution extends Error {}

function publierEtat(patch: Partial<DistributionSyncStatus>): void {
  etat = { ...etat, ...patch };
  listeners.forEach((listener) => listener(etat));
}

export function lireStatutSynchronisation(): DistributionSyncStatus {
  return etat;
}

export function ecouterStatutSynchronisation(listener: Listener): () => void {
  listeners.add(listener);
  listener(etat);
  return () => listeners.delete(listener);
}

async function rafraichirCompteur(): Promise<number> {
  const enAttente = await compterDistributionsEnAttente();
  publierEtat({ enAttente });
  return enAttente;
}

function creerId(): string {
  return `dist-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

async function preparerRepertoire(): Promise<void> {
  if (!FileSystem.documentDirectory) throw new Error('Le stockage local du téléphone est indisponible.');
  const existe = await FileSystem.getInfoAsync(REPERTOIRE_FILE);
  if (!existe.exists) await FileSystem.makeDirectoryAsync(REPERTOIRE_FILE, { intermediates: true });
}

export async function mettreEnFileDistribution(donnees: CreationDistribution): Promise<string> {
  const id = creerId();
  await preparerRepertoire();
  const photos: PhotoLocale[] = [];
  let facturePaiement: FactureLocale | null | undefined;
  try {
    const photosSource = donnees.photos ?? [];
    for (let index = 0; index < photosSource.length; index += 1) {
      const photo = photosSource[index];
      const extension = photo.type_mime.includes('png') ? 'png' : 'jpg';
      const destination = `${REPERTOIRE_FILE}${id}_${index}.${extension}`;
      await FileSystem.copyAsync({ from: photo.uri, to: destination });
      photos.push({ ...photo, uri: destination });
    }
    if (donnees.facture_paiement) {
      const extension = donnees.facture_paiement.type.includes('png') ? 'png' : 'jpg';
      const destination = `${REPERTOIRE_FILE}${id}_facture.${extension}`;
      await FileSystem.copyAsync({ from: donnees.facture_paiement.uri, to: destination });
      facturePaiement = { ...donnees.facture_paiement, uri: destination };
    }
    await ajouterDistributionEnFile<PayloadDistribution>(id, {
      ...donnees,
      photos,
      ...(facturePaiement ? { facture_paiement: facturePaiement } : {}),
    });
  } catch (error) {
    await Promise.all([
      ...photos.map((photo) => FileSystem.deleteAsync(photo.uri, { idempotent: true }).catch(() => undefined)),
      ...(facturePaiement
        ? [FileSystem.deleteAsync(facturePaiement.uri, { idempotent: true }).catch(() => undefined)]
        : []),
    ]);
    throw error;
  }
  await rafraichirCompteur();
  return id;
}

async function entetesAuthentification(): Promise<Record<string, string>> {
  const token = await authStorage.getAccessToken();
  return { 'x-channel': 'MOBILE', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

/** Un fichier local absent ne doit pas bloquer la distribution (photos optionnelles). */
async function fichierLocalExiste(uri: string): Promise<boolean> {
  if (Platform.OS === 'web' || /^https?:\/\//i.test(uri)) return true;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists;
  } catch {
    return false;
  }
}

/** Motifs d'échec réseau renvoyés par React Native, Android et iOS. */
const MOTIFS_ERREUR_TRANSPORT =
  /network request failed|failed to fetch|fetch failed|networkerror|network error|no route to host|host unreachable|connection (?:refused|reset|closed)|econnrefused|econnreset|unable to resolve host|could not retrieve file|aborted|abort|timed? ?out|timeout/i;

function messageErreur(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Connexion au serveur impossible.';
}

function estObjetJson(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function estErreurTransport(error: unknown): boolean {
  return MOTIFS_ERREUR_TRANSPORT.test(messageErreur(error));
}

/** Un abandon (timeout) ne doit pas être rejoué : le serveur a peut-être déjà traité. */
function estErreurExpiration(error: unknown): boolean {
  return /aborted|abort|timed? ?out|timeout/i.test(messageErreur(error));
}

/**
 * Construit le multipart exactement comme les ventes (`FormData` + fichiers).
 * Les photos et la facture sont optionnelles : un fichier local disparu est ignoré.
 */
async function construireFormulaireDistribution(
  donnees: CreationDistribution,
): Promise<FormData> {
  const formulaire = new FormData();
  for (const [cle, valeur] of Object.entries(donnees)) {
    if (cle === 'photos' || cle === 'facture_paiement') continue;
    if (valeur === undefined || valeur === null || valeur === '') continue;
    formulaire.append(cle, String(valeur));
  }

  const photos: PhotoLocale[] = donnees.photos ?? [];
  for (let index = 0; index < photos.length; index += 1) {
    const photo = photos[index];
    if (!photo?.uri || !(await fichierLocalExiste(photo.uri))) {
      if (photo?.uri) {
        console.warn(`[PHAOS] Photo locale introuvable, ignorée : ${photo.uri}`);
      }
      continue;
    }
    await ajouterFichierAuFormulaire(formulaire, 'photos', {
      uri: photo.uri,
      name: `preuve_distribution_${Date.now()}_${index}.jpg`,
      type: photo.type_mime || 'image/jpeg',
    });
  }

  const facture = donnees.facture_paiement;
  if (facture?.uri && (await fichierLocalExiste(facture.uri))) {
    await ajouterFichierAuFormulaire(formulaire, 'facture_paiement', {
      uri: facture.uri,
      name: facture.name || `facture_${Date.now()}.jpg`,
      type: facture.type || 'image/jpeg',
    });
  } else if (facture?.uri) {
    console.warn(`[PHAOS] Facture locale introuvable, ignorée : ${facture.uri}`);
  }

  return formulaire;
}

/** Envoi brut, identique aux ventes : `authenticatedFetch` + `FormData`. */
async function posterDistribution(
  donnees: CreationDistribution,
): Promise<Response> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_REQUETE_API_MS);
  try {
    return await authenticatedFetch(`${API_BASE_URL}/api/v1/distributions`, {
      method: 'POST',
      headers: await entetesAuthentification(),
      body: await construireFormulaireDistribution(donnees),
      signal: controleur.signal,
    });
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Envoie une distribution de la même manière qu'une vente : aucun pré-contrôle
 * réseau bloquant, on tente réellement le POST multipart. Une seule relance est
 * faite sur une autre adresse LAN si la première tentative échoue en connexion.
 */
export async function envoyerDistributionDirectement(
  donnees: CreationDistribution,
): Promise<ResultatCreationDistribution> {
  let reponse: Response;
  try {
    reponse = await posterDistribution(donnees);
  } catch (error) {
    const detail = messageErreur(error);

    if (!estErreurTransport(error)) {
      // Erreur applicative (stockage sécurisé, construction du formulaire…) :
      // remonter le vrai message plutôt qu'un faux « serveur inaccessible ».
      publierEtat({ dernierErreur: detail });
      throw error;
    }

    if (estErreurExpiration(error)) {
      publierEtat({ enLigne: false, dernierErreur: detail });
      throw new ErreurTransportDistribution(detail);
    }

    // Deuxième chance sur une autre adresse du réseau (ex. changement Wi-Fi/USB).
    const baseDetectee = await detecterBaseApi(true).catch(() => null);
    const adresseReessai = baseApiActive();
    if (baseDetectee && adresseReessai && adresseReessai !== API_BASE_URL) {
      try {
        reponse = await posterDistribution(donnees);
      } catch (erreurReessai) {
        const detailReessai = messageErreur(erreurReessai);
        publierEtat({ enLigne: false, dernierErreur: detailReessai });
        throw new ErreurTransportDistribution(detailReessai);
      }
    } else {
      publierEtat({ enLigne: false, dernierErreur: detail });
      throw new ErreurTransportDistribution(detail);
    }
  }

  publierEtat({ enLigne: true, dernierErreur: null });

  const resultatInconnu: unknown = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const resultat = estObjetJson(resultatInconnu) ? resultatInconnu : {};
    const message = Array.isArray(resultat.message)
      ? resultat.message.join(', ')
      : resultat.message;
    const messageHttp = reponse.status === 401
      ? 'Session expirée ou invalide. Reconnectez-vous pour synchroniser la distribution.'
      : reponse.status === 403
        ? 'Accès refusé. Vérifiez vos droits ou l’état de votre abonnement.'
        : typeof message === 'string' && message
          ? message
          : `Échec de l’enregistrement (${reponse.status}).`;
    throw new ErreurHttpDistribution(messageHttp);
  }

  if (!estObjetJson(resultatInconnu)) {
    throw new ErreurHttpDistribution(
      'Réponse API invalide : la distribution n’a pas été confirmée.',
    );
  }
  const resultat = 'data' in resultatInconnu
    ? resultatInconnu.data
    : resultatInconnu;
  if (
    !estObjetJson(resultat) ||
    typeof resultat.id !== 'string' ||
    !resultat.id.trim()
  ) {
    throw new ErreurHttpDistribution(
      'Réponse API invalide : identifiant de distribution manquant.',
    );
  }
  await Promise.all([
    marquerElementsTraites("produit", [donnees.produit_id], "synced"),
    marquerElementsTraites("menage", [donnees.menage_id], "synced"),
  ]);
  return { ...resultat, id: resultat.id };
}

async function notifierSynchronisationTerminee(): Promise<void> {
  try {
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      const demandee = await Notifications.requestPermissionsAsync();
      if (!demandee.granted) return;
    }
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Synchronisation terminée', body: 'Toutes les distributions en attente ont été envoyées.' },
      trigger: null,
    });
  } catch {
    // La synchronisation ne dépend pas de la disponibilité des notifications.
  }
}

export async function synchroniserDistributions(forcer = false): Promise<void> {
  if (synchronisationActive || (!forcer && etat.enLigne !== true)) return;
  synchronisationActive = true;
  publierEtat({ synchronisationEnCours: true, dernierErreur: null });
  const avaitDesElements = etat.enAttente > 0;
  try {
    const elements = await listerDistributionsEnAttente<PayloadDistribution>();
    for (const element of elements) {
      try {
        await envoyerDistributionDirectement(element.payload);
      } catch (error) {
        await incrementerTentativeDistribution(element.id);
        if (error instanceof ErreurTransportDistribution) {
          const baseAffichee = baseApiActive() ?? API_BASE_URL;
          invaliderBaseApi();
          publierEtat({
            dernierErreur: `Serveur API inaccessible (${baseAffichee}). ${error.message}`,
          });
          break;
        }
        const msg = error instanceof Error ? error.message : 'Erreur HTTP lors de la synchronisation.';
        const estErreurDefinitive =
          /produit non trouvé|introuvable|déjà été distribué|404|409/i.test(msg);
        if (estErreurDefinitive) {
          await supprimerDistributionDeLaFile(element.id);
          await Promise.all((element.payload.photos ?? []).map((photo) =>
            FileSystem.deleteAsync(photo.uri, { idempotent: true }).catch(() => undefined),
          ));
          if (element.payload.facture_paiement) {
            await FileSystem.deleteAsync(element.payload.facture_paiement.uri, { idempotent: true }).catch(() => undefined);
          }
        }
        publierEtat({ dernierErreur: msg });
        continue;
      }
      await supprimerDistributionDeLaFile(element.id);
      await Promise.all((element.payload.photos ?? []).map((photo) =>
        FileSystem.deleteAsync(photo.uri, { idempotent: true }).catch(() => undefined),
      ));
      if (element.payload.facture_paiement) {
        await FileSystem.deleteAsync(element.payload.facture_paiement.uri, { idempotent: true }).catch(() => undefined);
      }
      await rafraichirCompteur();
    }
  } catch (error) {
    publierEtat({
      dernierErreur: `Synchronisation interrompue : ${messageErreur(error)}`,
    });
  } finally {
    synchronisationActive = false;
    try {
      const restant = await rafraichirCompteur();
      publierEtat({ synchronisationEnCours: false });
      if (avaitDesElements && restant === 0) {
        await notifierSynchronisationTerminee();
      }
    } catch (error) {
      publierEtat({
        synchronisationEnCours: false,
        dernierErreur: `Impossible d’actualiser le compteur : ${messageErreur(error)}`,
      });
    }
  }
}

function mettreAJourEtatReseau(state: NetInfoState): void {
  // isInternetReachable mesure l'accès Internet public; l'API peut rester joignable sur le LAN.
  const connecte = state.isConnected === true;
  publierEtat({ enLigne: connecte });
  if (connecte) void synchroniserDistributions();
}

export async function demarrerSynchronisationDistributions(): Promise<() => void> {
  if (!notificationDemarree) {
    notificationDemarree = true;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }
  void detecterBaseApi();
  await rafraichirCompteur();
  if (!unsubscribeNetInfo) {
    unsubscribeNetInfo = NetInfo.addEventListener(mettreAJourEtatReseau);
    unsubscribeAppState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void NetInfo.fetch().then(mettreAJourEtatReseau).catch(() => undefined);
    });
    const initial = await NetInfo.fetch();
    mettreAJourEtatReseau(initial);
  }
  if (!syncTimer) {
    syncTimer = setInterval(() => {
      if (etat.enAttente > 0 && !synchronisationActive) {
        void synchroniserDistributions(true);
      }
    }, 15_000);
  }
  return () => {
    unsubscribeNetInfo?.();
    unsubscribeNetInfo = undefined;
    unsubscribeAppState?.remove();
    unsubscribeAppState = undefined;
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = undefined;
    }
  };
}
