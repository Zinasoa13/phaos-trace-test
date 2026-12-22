import type { Distribution } from './entities/distribution.entity/distribution.entity';
import type { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { serialiserDistribution } from './distributions-response';

describe('serialiserDistribution', () => {
  it('n’expose pas les relations cycliques dans le JSON de création', () => {
    const distribution = {
      id: 'distribution-1',
      produit_id: 'produit-1',
      produit: {
        id: 'produit-1',
        numero_serie: 'SERIE-1',
        modele: 'Foyer test',
        categorie: 'foyer',
      },
      piecesPreuve: [],
    } as Distribution;
    const piece = {
      id: 'preuve-1',
      url_fichier: '/uploads/preuve.jpg',
      type_mime: 'image/jpeg',
      date_capture: new Date('2026-12-05T00:00:00.000Z'),
      distribution,
    } as PiecePreuve;
    distribution.piecesPreuve = [piece];

    const socket: { parser?: { socket?: unknown } } = {};
    const parser: { socket?: unknown } = {};
    socket.parser = parser;
    parser.socket = socket;
    Object.assign(distribution, { request: socket });

    const resultat = serialiserDistribution(distribution);

    expect(() => JSON.stringify(resultat)).not.toThrow();
    expect(resultat).toMatchObject({
      id: 'distribution-1',
      produit_id: 'produit-1',
      produit: { numero_serie: 'SERIE-1' },
      piecesPreuve: [{ id: 'preuve-1' }],
    });
    expect(resultat).not.toHaveProperty('request');
    expect(resultat.piecesPreuve[0]).not.toHaveProperty('distribution');
  });
});
