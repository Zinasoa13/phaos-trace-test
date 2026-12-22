export type CoordonneesCarte = [latitude: number, longitude: number];

export const MAP_CONFIG = {
  tileUrl:
    import.meta.env.VITE_OSM_TILE_URL ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:
    import.meta.env.VITE_OSM_ATTRIBUTION || '© OpenStreetMap contributors',
  centerFallback: [-18.8792, 47.5079] as CoordonneesCarte,
  zoomDefaut: 6,
  zoomMax: 19,
  couleursMarqueurs: {
    entrepot: '#2563eb',
    distribution: '#059669',
  },
  couleurTrajet: '#7c3aed',
} as const;
