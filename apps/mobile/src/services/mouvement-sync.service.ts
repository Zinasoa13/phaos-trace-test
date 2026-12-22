import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import * as FileSystem from 'expo-file-system/legacy';
import { AppState, Platform } from 'react-native';
import {
  ajouterMouvementEnFile,
  compterMouvementsEnAttente,
  incrementerTentativeMouvement,
  listerMouvementsEnAttente,
  marquerElementsTraites,
  supprimerElementsTraites,
  supprimerMouvementDeLaFile,
  type MouvementQueueEntry,
  type TypeElementTraite,
  type TypeMouvementFile,
} from '../database/offline-db';
import { detecterBaseApi, invaliderBaseApi } from './api-base';
import { ErreurApi, estErreurTransport, messageErreur } from './mouvement-http';

/**
 * File d'attente hors ligne des mouvements terrain autres que les distributions
 * (ventes, retours, rebuts, suivi d'usage SAV).
 *
 * Principe : l'envoi est tenté immédiatement ; si le réseau est indisponible,
 * le mouvement (et ses photos) est conservé sur le téléphone, puis rejoué dans
 * l'ordre de saisie dès que la connexion revient.
 */

const REPERTOIRE_FILE = `${FileSystem.documentDirectory || ''}mouvement-queue/`;
const INTERVALLE_REESSAI_MS = 15_000;

export interface ElementTraiteRef {
  type: TypeElementTraite;
  ids: string[];
}

export interface GestionnaireMouvement<T = any> {
  /** Envoi direct à l'API (et marquage local des éléments traités en cas de succès). */
  envoyer: (payload: T) => Promise<unknown>;
  /** Produits / ménages à masquer des listes tant que le mouvement est en attente. */
  elementsTraites?: (payload: T) => ElementTraiteRef[];
}

export interface ResultatEnAttente {
  enAttenteSync: true;
  id: string;
  message: string;
}

export function estResultatEnAttente(valeur: unknown): valeur is ResultatEnAttente {
  return (
    typeof valeur === 'object' &&
    valeur !== null &&
    (valeur as { enAttenteSync?: unknown }).enAttenteSync === true
  );
}

export interface MouvementSyncStatus {
  enAttente: number;
  synchronisationEnCours: boolean;
  dernierErreur?: string | null;
}

type Listener = (status: MouvementSyncStatus) => void;

const gestionnaires = new Map<TypeMouvementFile, GestionnaireMouvement>();
const listeners = new Set<Listener>();
let etat: MouvementSyncStatus = { enAttente: 0, synchronisationEnCours: false, dernierErreur: null };
let enLigne: boolean | null = null;
let synchronisationActive = false;
let unsubscribeNetInfo: (() => void) | undefined;
let unsubscribeAppState: { remove: () => void } | undefined;
let syncTimer: ReturnType<typeof setInterval> | undefined;

/** Déclare comment envoyer un type de mouvement (appelé au chargement de chaque module d'API). */
export function enregistrerGestionnaireMouvement<T>(
  type: TypeMouvementFile,
  gestionnaire: GestionnaireMouvement<T>,
): void {
  gestionnaires.set(type, gestionnaire as GestionnaireMouvement);
}

function publierEtat(patch: Partial<MouvementSyncStatus>): void {
  etat = { ...etat, ...patch };
  listeners.forEach((listener) => listener(etat));
}

export function lireStatutMouvements(): MouvementSyncStatus {
  return etat;
}

export function ecouterStatutMouvements(listener: Listener): () => void {
  listeners.add(listener);
  listener(etat);
  return () => listeners.delete(listener);
}

async function rafraichirCompteur(): Promise<number> {
  const enAttente = await compterMouvementsEnAttente();
  publierEtat({ enAttente });
  return enAttente;
}

function creerId(): string {
  return `mvt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/* ------------------------------------------------------------------ */
/* Fichiers (photos, facture) : copiés dans le stockage durable        */
/* ------------------------------------------------------------------ */

function stockageFichiersDisponible(): boolean {
  return Platform.OS !== 'web' && Boolean(FileSystem.documentDirectory);
}

function estUriLocale(uri: string): boolean {
  return (
    uri.length > 0 &&
    !/^https?:\/\//i.test(uri) &&
    !uri.startsWith('/uploads/') &&
    !uri.startsWith(REPERTOIRE_FILE)
  );
}

function extensionDe(uri: string): string {
  const trouvee = /\.(png|jpe?g|webp|heic)(?:[?#].*)?$/i.exec(uri);
  return trouvee ? trouvee[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
}

async function preparerRepertoire(): Promise<void> {
  const existe = await FileSystem.getInfoAsync(REPERTOIRE_FILE);
  if (!existe.exists) await FileSystem.makeDirectoryAsync(REPERTOIRE_FILE, { intermediates: true });
}

/**
 * Parcourt le mouvement et copie chaque fichier local (clés `uri` et `photos_urls`)
 * dans le répertoire de la file, car les fichiers du cache peuvent être purgés.
 */
async function copierFichiersLocaux(
  valeur: unknown,
  id: string,
  copies: string[],
): Promise<unknown> {
  const copier = async (uri: string): Promise<string> => {
    if (!estUriLocale(uri)) return uri;
    const destination = `${REPERTOIRE_FILE}${id}_${copies.length}.${extensionDe(uri)}`;
    await FileSystem.copyAsync({ from: uri, to: destination });
    copies.push(destination);
    return destination;
  };

  if (Array.isArray(valeur)) {
    const resultat: unknown[] = [];
    for (const element of valeur) resultat.push(await copierFichiersLocaux(element, id, copies));
    return resultat;
  }
  if (typeof valeur === 'object' && valeur !== null) {
    const resultat: Record<string, unknown> = {};
    for (const [cle, element] of Object.entries(valeur)) {
      if (cle === 'uri' && typeof element === 'string') {
        resultat[cle] = await copier(element);
      } else if (cle === 'photos_urls' && Array.isArray(element)) {
        const uris: unknown[] = [];
        for (const uri of element) uris.push(typeof uri === 'string' ? await copier(uri) : uri);
        resultat[cle] = uris;
      } else {
        resultat[cle] = await copierFichiersLocaux(element, id, copies);
      }
    }
    return resultat;
  }
  return valeur;
}

function collecterFichiersDeLaFile(valeur: unknown, fichiers: string[] = []): string[] {
  if (typeof valeur === 'string') {
    if (stockageFichiersDisponible() && valeur.startsWith(REPERTOIRE_FILE)) fichiers.push(valeur);
  } else if (Array.isArray(valeur)) {
    valeur.forEach((element) => collecterFichiersDeLaFile(element, fichiers));
  } else if (typeof valeur === 'object' && valeur !== null) {
    Object.values(valeur).forEach((element) => collecterFichiersDeLaFile(element, fichiers));
  }
  return fichiers;
}

async function supprimerFichiers(uris: string[]): Promise<void> {
  await Promise.all(
    uris.map((uri) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined)),
  );
}

/* ------------------------------------------------------------------ */
/* Mise en file et envoi                                               */
/* ------------------------------------------------------------------ */

async function marquerEnAttente(
  gestionnaire: GestionnaireMouvement | undefined,
  payload: unknown,
): Promise<void> {
  for (const element of gestionnaire?.elementsTraites?.(payload) ?? []) {
    await marquerElementsTraites(element.type, element.ids, 'pending');
  }
}

async function retirerMarquesEnAttente(
  gestionnaire: GestionnaireMouvement | undefined,
  payload: unknown,
): Promise<void> {
  for (const element of gestionnaire?.elementsTraites?.(payload) ?? []) {
    await supprimerElementsTraites(element.type, element.ids, 'pending');
  }
}

export async function mettreEnFileMouvement<T>(
  type: TypeMouvementFile,
  payload: T,
): Promise<string> {
  const id = creerId();
  const copies: string[] = [];
  let aStocker: unknown = payload;
  try {
    if (stockageFichiersDisponible()) {
      await preparerRepertoire();
      aStocker = await copierFichiersLocaux(payload, id, copies);
    }
    await ajouterMouvementEnFile(id, type, aStocker);
    await marquerEnAttente(gestionnaires.get(type), aStocker);
  } catch (error) {
    await supprimerMouvementDeLaFile(id).catch(() => undefined);
    await supprimerFichiers(copies);
    throw error;
  }
  await rafraichirCompteur();
  return id;
}

/**
 * Envoie le mouvement tout de suite ; en cas d'échec réseau, le conserve dans la
 * file et renvoie un `ResultatEnAttente`. Les refus de l'API (validation, droits,
 * abonnement…) sont relancés tels quels : ils ne doivent pas être mis en attente.
 */
export async function executerOuMettreEnFile<R>(
  type: TypeMouvementFile,
  payload: unknown,
): Promise<R | ResultatEnAttente> {
  const gestionnaire = gestionnaires.get(type);
  if (!gestionnaire) {
    throw new Error(`Aucun gestionnaire enregistré pour le mouvement « ${type} ».`);
  }
  try {
    return (await gestionnaire.envoyer(payload)) as R;
  } catch (error) {
    if (!estErreurTransport(error)) throw error;
    const detail = messageErreur(error);
    const id = await mettreEnFileMouvement(type, payload);
    return {
      enAttenteSync: true,
      id,
      message: `Réseau indisponible (${detail}) : opération enregistrée sur le téléphone, elle sera envoyée dès le retour de la connexion.`,
    };
  }
}

/** Refus définitif de l'API : inutile de rejouer (donnée invalide, déjà traitée, introuvable). */
function estRejetDefinitif(error: unknown): boolean {
  return (
    error instanceof ErreurApi &&
    error.status >= 400 &&
    error.status < 500 &&
    ![401, 403, 408, 429].includes(error.status)
  );
}

async function abandonner(element: MouvementQueueEntry): Promise<void> {
  await supprimerMouvementDeLaFile(element.id);
  await supprimerFichiers(collecterFichiersDeLaFile(element.payload));
  await retirerMarquesEnAttente(gestionnaires.get(element.type), element.payload);
}

export async function synchroniserMouvements(forcer = false): Promise<void> {
  if (synchronisationActive || (!forcer && enLigne !== true)) return;
  synchronisationActive = true;
  publierEtat({ synchronisationEnCours: true, dernierErreur: null });
  try {
    const elements = await listerMouvementsEnAttente();
    for (const element of elements) {
      const gestionnaire = gestionnaires.get(element.type);
      if (!gestionnaire) {
        // Module d'API pas encore chargé : on réessaiera au prochain passage.
        continue;
      }
      try {
        await gestionnaire.envoyer(element.payload);
      } catch (error) {
        const detail = messageErreur(error);
        await incrementerTentativeMouvement(element.id, detail);
        if (estErreurTransport(error)) {
          invaliderBaseApi();
          void detecterBaseApi(true).catch(() => null);
          publierEtat({ dernierErreur: `Serveur API inaccessible. ${detail}` });
          break;
        }
        if (estRejetDefinitif(error)) {
          await abandonner(element);
          publierEtat({ dernierErreur: `Opération refusée par le serveur : ${detail}` });
        } else {
          publierEtat({ dernierErreur: detail });
        }
        continue;
      }
      await supprimerMouvementDeLaFile(element.id);
      await supprimerFichiers(collecterFichiersDeLaFile(element.payload));
      await rafraichirCompteur();
    }
  } catch (error) {
    publierEtat({ dernierErreur: `Synchronisation interrompue : ${messageErreur(error)}` });
  } finally {
    synchronisationActive = false;
    try {
      await rafraichirCompteur();
    } catch (error) {
      publierEtat({ dernierErreur: `Impossible d’actualiser le compteur : ${messageErreur(error)}` });
    }
    publierEtat({ synchronisationEnCours: false });
  }
}

function mettreAJourEtatReseau(state: NetInfoState): void {
  enLigne = state.isConnected === true;
  if (enLigne) void synchroniserMouvements();
}

export async function demarrerSynchronisationMouvements(): Promise<() => void> {
  await rafraichirCompteur();
  if (!unsubscribeNetInfo) {
    unsubscribeNetInfo = NetInfo.addEventListener(mettreAJourEtatReseau);
    unsubscribeAppState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void NetInfo.fetch().then(mettreAJourEtatReseau).catch(() => undefined);
    });
    mettreAJourEtatReseau(await NetInfo.fetch());
  }
  if (!syncTimer) {
    syncTimer = setInterval(() => {
      if (etat.enAttente > 0 && !synchronisationActive) void synchroniserMouvements(true);
    }, INTERVALLE_REESSAI_MS);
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
