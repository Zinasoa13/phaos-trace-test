export interface CentreRegionMadagascar {
  nom: string;
  lat: number;
  lng: number;
  variantes: string[];
}

export const REGIONS_MADAGASCAR: CentreRegionMadagascar[] = [
  { nom: 'Alaotra-Mangoro', lat: -17.48, lng: 48.48, variantes: ['Alaotra Mangoro', 'Alaotra-Mangoro'] },
  { nom: 'Amoron’i Mania', lat: -20.14, lng: 47.24, variantes: ['Amoron i Mania', 'Amoron-I Mania', 'Amoron’i Mania'] },
  { nom: 'Analamanga', lat: -18.91, lng: 47.52, variantes: ['Analamanga'] },
  { nom: 'Analanjirofo', lat: -16.98, lng: 49.70, variantes: ['Analanjirofo'] },
  { nom: 'Androy', lat: -25.03, lng: 46.98, variantes: ['Androy'] },
  { nom: 'Anosy', lat: -24.35, lng: 47.05, variantes: ['Anosy'] },
  { nom: 'Atsimo-Andrefana', lat: -23.35, lng: 43.67, variantes: ['Atsimo Andrefana', 'Atsimo-Andrefana', 'Toliara'] },
  { nom: 'Atsimo-Atsinanana', lat: -23.05, lng: 47.22, variantes: ['Atsimo Atsinanana', 'Atsimo-Atsinanana'] },
  { nom: 'Atsinanana', lat: -18.15, lng: 49.40, variantes: ['Atsinanana'] },
  { nom: 'Betsiboka', lat: -16.20, lng: 46.95, variantes: ['Betsiboka'] },
  { nom: 'Boeny', lat: -15.72, lng: 46.32, variantes: ['Boeny', 'Mahajanga'] },
  { nom: 'Bongolava', lat: -18.22, lng: 46.15, variantes: ['Bongolava'] },
  { nom: 'Diana', lat: -13.30, lng: 49.30, variantes: ['Diana', 'Antsiranana'] },
  { nom: 'Haute Matsiatra', lat: -21.45, lng: 47.09, variantes: ['Haute Matsiatra', 'Matsiatra Ambony'] },
  { nom: 'Ihorombe', lat: -22.40, lng: 46.12, variantes: ['Ihorombe'] },
  { nom: 'Itasy', lat: -19.00, lng: 46.75, variantes: ['Itasy'] },
  { nom: 'Melaky', lat: -18.00, lng: 44.03, variantes: ['Melaky'] },
  { nom: 'Menabe', lat: -20.28, lng: 44.28, variantes: ['Menabe'] },
  { nom: 'Sava', lat: -14.27, lng: 50.17, variantes: ['Sava'] },
  { nom: 'Sofia', lat: -14.88, lng: 48.20, variantes: ['Sofia'] },
  { nom: 'Vakinankaratra', lat: -19.87, lng: 47.03, variantes: ['Vakinankaratra'] },
  { nom: 'Vatovavy', lat: -21.55, lng: 48.00, variantes: ['Vatovavy'] },
  { nom: 'Fitovinany', lat: -21.30, lng: 48.15, variantes: ['Fitovinany'] },
];

function normaliserCleRegion(region: string): string {
  return region
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('fr-FR');
}

const INDEX_REGIONS = new Map<string, CentreRegionMadagascar>();
for (const region of REGIONS_MADAGASCAR) {
  for (const variante of [region.nom, ...region.variantes]) {
    INDEX_REGIONS.set(normaliserCleRegion(variante), region);
  }
}

export function trouverRegionMadagascar(
  region: string | null | undefined,
): CentreRegionMadagascar | undefined {
  if (!region?.trim()) return undefined;
  return INDEX_REGIONS.get(normaliserCleRegion(region));
}

function hashDeterministe(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function resoudreCoordonneesRegion(
  region: string | null | undefined,
  identifiant: string,
): { latitude: number; longitude: number } | null {
  const centre = trouverRegionMadagascar(region);
  if (!centre) return null;

  const hash = hashDeterministe(identifiant);
  const jitterLatitude = (((hash & 0xffff) / 0xffff) - 0.5) * 0.04;
  const jitterLongitude = ((((hash >>> 16) & 0xffff) / 0xffff) - 0.5) * 0.04;
  return {
    latitude: Number((centre.lat + jitterLatitude).toFixed(6)),
    longitude: Number((centre.lng + jitterLongitude).toFixed(6)),
  };
}

/**
 * Région de Madagascar la plus proche d'une position GPS (distance au centre
 * de région). Approximation suffisante pour rattacher un mouvement terrain à
 * sa région quand l'agent ne la saisit pas. Renvoie undefined hors Madagascar.
 */
export function regionDepuisCoordonnees(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): string | undefined {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  // Emprise approximative de Madagascar.
  if (lat < -26 || lat > -11.5 || lng < 43 || lng > 51) return undefined;

  let plusProche: CentreRegionMadagascar | undefined;
  let distanceMin = Number.POSITIVE_INFINITY;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  for (const region of REGIONS_MADAGASCAR) {
    const dLat = region.lat - lat;
    const dLng = (region.lng - lng) * cosLat;
    const distance = dLat * dLat + dLng * dLng;
    if (distance < distanceMin) {
      distanceMin = distance;
      plusProche = region;
    }
  }
  return plusProche?.nom;
}
