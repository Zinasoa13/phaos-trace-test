import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import {
  calculerZoneRecadrage,
  orientationsDifferentes,
  type Rectangle,
  type Taille,
} from './recadrageVisee';

export interface ImageLocale {
  uri: string;
  type_mime: string;
  width?: number;
  height?: number;
}

export interface ImageCompressee extends ImageLocale {
  uri: string;
  type_mime: 'image/jpeg';
}

const LARGEUR_MAX_PIXELS = 1600;
const QUALITE_JPEG = 0.7;

/** Redimensionne les grands clichés et les convertit en JPEG compressé. */
export async function compresserImage(photo: ImageLocale): Promise<ImageCompressee> {
  const dimensionMax = Math.max(photo.width || 0, photo.height || 0);
  const actions = dimensionMax > LARGEUR_MAX_PIXELS
    ? [{ resize: photo.width! >= photo.height! ? { width: LARGEUR_MAX_PIXELS } : { height: LARGEUR_MAX_PIXELS } }]
    : [];
  const resultat = await manipulateAsync(photo.uri, actions, {
    compress: QUALITE_JPEG,
    format: SaveFormat.JPEG,
  });

  return {
    ...photo,
    uri: resultat.uri,
    type_mime: 'image/jpeg',
    width: resultat.width,
    height: resultat.height,
  };
}

export async function compresserImages<T extends ImageLocale>(photos: T[]): Promise<Array<T & ImageCompressee>> {
  const resultat: Array<T & ImageCompressee> = [];
  for (const photo of photos) {
    resultat.push({ ...photo, ...await compresserImage(photo) });
  }
  return resultat;
}

/**
 * Recadre une photo sur le cadre de visée affiché pendant la prise de vue.
 *
 * `vue` est la taille de l'aperçu caméra et `cadre` la fenêtre de visée dans
 * ce même repère. Si l'orientation de la photo ne correspond pas à celle de
 * l'aperçu (métadonnées EXIF non appliquées), l'image est d'abord normalisée ;
 * si elle reste différente (appareil tourné), la photo est rendue entière
 * plutôt que mal recadrée.
 */
export async function recadrerSurVisee<T extends ImageLocale>(
  photo: T,
  vue: Taille,
  cadre: Rectangle,
): Promise<T> {
  let source: ImageLocale = photo;
  let taille: Taille = { largeur: photo.width ?? 0, hauteur: photo.height ?? 0 };

  if (taille.largeur <= 0 || taille.hauteur <= 0 || orientationsDifferentes(taille, vue)) {
    const normalisee = await manipulateAsync(photo.uri, [], { compress: 1, format: SaveFormat.JPEG });
    source = { ...photo, uri: normalisee.uri, width: normalisee.width, height: normalisee.height };
    taille = { largeur: normalisee.width, hauteur: normalisee.height };
    if (orientationsDifferentes(taille, vue)) return { ...photo, ...source };
  }

  const zone = calculerZoneRecadrage(taille, vue, cadre);
  if (!zone) return { ...photo, ...source };

  const resultat = await manipulateAsync(source.uri, [{ crop: zone }], {
    compress: 0.9,
    format: SaveFormat.JPEG,
  });
  return {
    ...photo,
    uri: resultat.uri,
    type_mime: 'image/jpeg',
    width: resultat.width,
    height: resultat.height,
  };
}
