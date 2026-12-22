import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT_API = 3000;
const URL_API_PAR_DEFAUT = 'http://192.168.42.75:3000';

/**
 * Adresses connues de la machine de développement.
 * Elles servent uniquement de secours quand l'hôte Expo n'est pas joignable :
 * la détection ci-dessous choisit automatiquement la première qui répond.
 */
const BASES_CONNUES = [
  'http://192.168.42.75:3000',
  'http://192.168.88.5:3000',
];

const DELAI_SONDAGE_MS = 2_000;
const DUREE_CACHE_DETECTION_MS = 60_000;

function sansSlashFinal(url: string): string {
  return url.replace(/\/+$/, '');
}

/** Extrait l'hôte d'une valeur du type "192.168.1.20:8082" ou "http://192.168.1.20:8082". */
function extraireHote(valeur?: string | null): string | null {
  if (!valeur) return null;
  const sansSchema = valeur.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const hote = sansSchema.split('/')[0].split(':')[0];
  return hote || null;
}

function hoteJoignable(valeur: string): boolean {
  return (
    valeur === 'localhost' ||
    valeur === '127.0.0.1' ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(valeur) ||
    valeur.endsWith('.local')
  );
}

function hoteExpo(): string | null {
  return (
    extraireHote(Constants.expoConfig?.hostUri) ??
    extraireHote(
      (Constants as unknown as { expoGoConfig?: { debuggerHost?: string } })
        .expoGoConfig?.debuggerHost,
    )
  );
}

/** Adresse la plus probable, utilisée pour l'affichage et comme premier essai. */
function baseProbable(): string {
  const urlEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (urlEnv) return sansSlashFinal(urlEnv);

  if (__DEV__) {
    const hote = hoteExpo();
    const loopback = hote === 'localhost' || hote === '127.0.0.1';
    // Sur un téléphone, « localhost » désigne le téléphone lui-même : on l'ignore.
    if (hote && hoteJoignable(hote) && (Platform.OS === 'web' || !loopback)) {
      return `http://${hote}:${PORT_API}`;
    }
  }

  return URL_API_PAR_DEFAUT;
}

/**
 * Toutes les adresses à essayer, par ordre de préférence :
 * URL explicite, hôte Expo, adresses LAN connues, émulateur Android, loopback
 * (utile avec `adb reverse` ou en web).
 */
export function basesCandidates(): string[] {
  const candidates: string[] = [];
  const ajouter = (url: string | null | undefined) => {
    if (!url) return;
    const propre = sansSlashFinal(url.trim());
    if (propre && !candidates.includes(propre)) candidates.push(propre);
  };

  ajouter(process.env.EXPO_PUBLIC_API_URL);

  if (__DEV__) {
    const hote = hoteExpo();
    if (hote && hoteJoignable(hote)) ajouter(`http://${hote}:${PORT_API}`);
  }

  BASES_CONNUES.forEach(ajouter);
  ajouter(`http://10.0.2.2:${PORT_API}`);
  ajouter(`http://localhost:${PORT_API}`);
  ajouter(`http://127.0.0.1:${PORT_API}`);

  return candidates;
}

let baseActive: string | null = null;
let expirationDetection = 0;
let detectionEnCours: Promise<string | null> | null = null;

/** Adresse qui a répondu au dernier sondage, ou `null` si aucune. */
export function baseApiActive(): string | null {
  return baseActive;
}

export function invaliderBaseApi(): void {
  baseActive = null;
  expirationDetection = 0;
}

async function sonder(base: string): Promise<boolean> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_SONDAGE_MS);
  try {
    // Toute réponse HTTP (même 401) prouve que le serveur est joignable.
    await fetch(`${base}/`, { method: 'GET', signal: controleur.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Cherche l'adresse de l'API qui répond réellement sur le réseau courant.
 * Le résultat est mis en cache 60 s pour ne pas ralentir les envois.
 */
export async function detecterBaseApi(force = false): Promise<string | null> {
  if (!force && baseActive && Date.now() < expirationDetection) {
    return baseActive;
  }
  if (detectionEnCours) return detectionEnCours;

  detectionEnCours = (async () => {
    for (const base of basesCandidates()) {
      if (await sonder(base)) {
        baseActive = base;
        expirationDetection = Date.now() + DUREE_CACHE_DETECTION_MS;
        return base;
      }
    }
    baseActive = null;
    expirationDetection = 0;
    return null;
  })().finally(() => {
    detectionEnCours = null;
  });

  return detectionEnCours;
}

export const API_BASE_URL = baseProbable();

if (__DEV__) {
  // Visible dans les logs Expo : permet de vérifier immédiatement l'adresse utilisée.
  console.log(`[PHAOS] API probable : ${API_BASE_URL}`);
  console.log(`[PHAOS] API candidates : ${basesCandidates().join(', ')}`);
}
