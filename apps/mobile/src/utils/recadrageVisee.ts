/**
 * Conversion du cadre de visée (coordonnées écran) en zone de recadrage
 * (pixels de la photo).
 *
 * L'aperçu de CameraView remplit sa vue en mode « cover » : la photo est
 * agrandie jusqu'à couvrir toute la vue puis centrée, l'excédent étant
 * rogné. On refait le même calcul à l'envers pour savoir quels pixels de
 * la photo se trouvaient sous le cadre au moment de la capture.
 */

export interface Taille {
  largeur: number;
  hauteur: number;
}

export interface Rectangle extends Taille {
  x: number;
  y: number;
}

export interface ZoneRecadrage {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export function calculerZoneRecadrage(
  photo: Taille,
  vue: Taille,
  cadre: Rectangle,
): ZoneRecadrage | null {
  if (
    photo.largeur <= 0 ||
    photo.hauteur <= 0 ||
    vue.largeur <= 0 ||
    vue.hauteur <= 0 ||
    cadre.largeur <= 0 ||
    cadre.hauteur <= 0
  ) {
    return null;
  }

  const echelle = Math.max(vue.largeur / photo.largeur, vue.hauteur / photo.hauteur);
  const decalageX = (photo.largeur * echelle - vue.largeur) / 2;
  const decalageY = (photo.hauteur * echelle - vue.hauteur) / 2;

  const gauche = Math.max(0, Math.floor((cadre.x + decalageX) / echelle));
  const haut = Math.max(0, Math.floor((cadre.y + decalageY) / echelle));
  const droite = Math.min(photo.largeur, Math.ceil((cadre.x + cadre.largeur + decalageX) / echelle));
  const bas = Math.min(photo.hauteur, Math.ceil((cadre.y + cadre.hauteur + decalageY) / echelle));

  const width = droite - gauche;
  const height = bas - haut;
  if (width <= 0 || height <= 0) return null;

  return { originX: gauche, originY: haut, width, height };
}

/** Vrai si la photo et la vue n'ont pas la même orientation (portrait/paysage). */
export function orientationsDifferentes(photo: Taille, vue: Taille): boolean {
  return photo.largeur > photo.hauteur !== vue.largeur > vue.hauteur;
}
