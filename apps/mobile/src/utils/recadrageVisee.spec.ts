import { describe, expect, it } from '@jest/globals';
import { calculerZoneRecadrage, orientationsDifferentes } from './recadrageVisee';

describe('calculerZoneRecadrage', () => {
  it('convertit le cadre quand la photo a exactement le format de la vue', () => {
    // Vue 300x400, photo 3000x4000 : échelle 0,1, aucun rognage.
    const zone = calculerZoneRecadrage(
      { largeur: 3000, hauteur: 4000 },
      { largeur: 300, hauteur: 400 },
      { x: 24, y: 38, largeur: 252, hauteur: 324 },
    );
    expect(zone).toEqual({ originX: 240, originY: 380, width: 2520, height: 3240 });
  });

  it('tient compte du rognage horizontal de l’aperçu (mode cover)', () => {
    // Vue 300x600 (1:2), photo 3000x4000 (3:4) : échelle 0,15, la photo
    // affichée fait 450 de large, 75 px sont rognés de chaque côté.
    const zone = calculerZoneRecadrage(
      { largeur: 3000, hauteur: 4000 },
      { largeur: 300, hauteur: 600 },
      { x: 0, y: 0, largeur: 300, hauteur: 600 },
    );
    expect(zone).toEqual({ originX: 500, originY: 0, width: 2000, height: 4000 });
  });

  it('borne la zone aux dimensions de la photo', () => {
    const zone = calculerZoneRecadrage(
      { largeur: 1000, hauteur: 1000 },
      { largeur: 100, hauteur: 100 },
      { x: -10, y: -10, largeur: 200, hauteur: 200 },
    );
    expect(zone).toEqual({ originX: 0, originY: 0, width: 1000, height: 1000 });
  });

  it('renvoie null pour des dimensions inexploitables', () => {
    expect(
      calculerZoneRecadrage(
        { largeur: 0, hauteur: 4000 },
        { largeur: 300, hauteur: 400 },
        { x: 0, y: 0, largeur: 10, hauteur: 10 },
      ),
    ).toBeNull();
  });
});

describe('orientationsDifferentes', () => {
  it('détecte une photo paysage dans une vue portrait', () => {
    expect(orientationsDifferentes({ largeur: 4000, hauteur: 3000 }, { largeur: 300, hauteur: 600 })).toBe(true);
    expect(orientationsDifferentes({ largeur: 3000, hauteur: 4000 }, { largeur: 300, hauteur: 600 })).toBe(false);
  });
});
