import L from 'leaflet';

interface OptionsPin {
  /** Hauteur du pin en pixels (la largeur suit le ratio). */
  taille?: number;
  /** Mise en évidence (élément sélectionné) : halo + légère surélévation. */
  actif?: boolean;
  /** Lettre ou symbole affiché dans la tête du pin (optionnel). */
  symbole?: string;
}

const cache = new Map<string, L.DivIcon>();

/**
 * Icône de localisation « épingle » (goutte avec point central), utilisée à la
 * place des simples points sur toutes les cartes. La pointe du pin est ancrée
 * sur la coordonnée.
 */
export function iconePin(
  couleur: string,
  { taille = 34, actif = false, symbole }: OptionsPin = {},
): L.DivIcon {
  const cle = `${couleur}|${taille}|${actif}|${symbole ?? ''}`;
  const existante = cache.get(cle);
  if (existante) return existante;

  const largeur = Math.round(taille * 0.75);
  const halo = actif
    ? `<ellipse cx="12" cy="30" rx="9" ry="3" fill="${couleur}" opacity="0.35"/>`
    : `<ellipse cx="12" cy="30" rx="6" ry="2" fill="#0f172a" opacity="0.25"/>`;
  const centre = symbole
    ? `<text x="12" y="15" text-anchor="middle" font-size="9" font-weight="800" fill="${couleur}" font-family="sans-serif">${symbole}</text>`
    : `<circle cx="12" cy="11" r="4" fill="white"/>`;

  const html = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 32" width="${largeur}" height="${taille}" style="display:block;filter:drop-shadow(0 1px 2px rgba(15,23,42,.45));${actif ? 'transform:translateY(-3px) scale(1.15);transform-origin:50% 100%;' : ''}">
    ${halo}
    <path d="M12 0C5.9 0 1 4.9 1 11c0 8.2 11 20 11 20s11-11.8 11-20C23 4.9 18.1 0 12 0z" fill="${couleur}" stroke="white" stroke-width="1.5"/>
    ${symbole ? '<circle cx="12" cy="11" r="6.5" fill="white"/>' : ''}
    ${centre}
  </svg>`;

  const icone = L.divIcon({
    className: 'phaos-pin',
    html,
    iconSize: [largeur, taille],
    iconAnchor: [largeur / 2, taille],
    popupAnchor: [0, -taille + 4],
  });
  cache.set(cle, icone);
  return icone;
}
