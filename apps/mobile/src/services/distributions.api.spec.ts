import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { distributionsApi, type CreationDistribution } from './distributions.api';
import {
  envoyerDistributionDirectement,
  ErreurTransportDistribution,
  mettreEnFileDistribution,
} from './distribution-sync.service';
import { compresserImages } from '../utils/imageCompression';

jest.mock('./api-client', () => ({ authenticatedFetch: jest.fn() }));
jest.mock('./auth.storage', () => ({ authStorage: { getAccessToken: jest.fn() } }));
jest.mock('../utils/imageCompression', () => ({
  compresserImages: jest.fn(async (photos) => photos),
}));
jest.mock('./produits.api', () => ({ produitsApi: { rechercher: jest.fn() } }));
jest.mock('./distribution-sync.service', () => ({
  envoyerDistributionDirectement: jest.fn(),
  mettreEnFileDistribution: jest.fn(),
  ErreurTransportDistribution: class ErreurTransportDistribution extends Error {},
}));

const payload: CreationDistribution = {
  produit_id: 'produit-1',
  projet_id: 'projet-1',
  menage_id: 'menage-1',
  canal: 'gratuit',
  statut_paiement: 'non_applicable',
  latitude: -18.91,
  longitude: 47.52,
  date_capture_appareil: '2026-05-12T08:30:00.000Z',
  photos: [{
    id: 'photo-1',
    uri: 'file:///preuve.jpg',
    type_mime: 'image/jpeg',
    date_capture: '2026-05-12T08:30:00.000Z',
  }],
};

const envoyerDirect = jest.mocked(envoyerDistributionDirectement);
const mettreEnFile = jest.mocked(mettreEnFileDistribution);

describe('distributionsApi.creer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('TU-01 envoie en ligne sur un réseau local même si Internet public est injoignable', async () => {
    envoyerDirect.mockResolvedValue({ id: 'distribution-1' });

    const resultat = await distributionsApi.creer(payload);

    expect(envoyerDirect).toHaveBeenCalledWith(payload);
    expect(mettreEnFile).not.toHaveBeenCalled();
    expect(resultat).toMatchObject({
      id: 'distribution-1',
      enAttenteSync: false,
      statut_sync: 'synchronisee',
    });
  });

  it('TU-02 transmet au backend le produit scanné, le ménage et les coordonnées GPS', async () => {
    envoyerDirect.mockResolvedValue({ id: 'distribution-scan' });
    const distributionScannee = {
      ...payload,
      produit_id: 'produit-scan-qr',
      menage_id: 'menage-beneficiaire',
      latitude: -19.02,
      longitude: 47.53,
    };

    await distributionsApi.creer(distributionScannee);

    expect(envoyerDirect).toHaveBeenCalledWith(distributionScannee);
    expect(mettreEnFile).not.toHaveBeenCalled();
  });

  it('TU-07 ne met pas en file une erreur HTTP métier', async () => {
    envoyerDirect.mockRejectedValue(
      new Error('Distribution refusée par le serveur.'),
    );

    await expect(distributionsApi.creer(payload)).rejects.toThrow(
      'Distribution refusée par le serveur.',
    );

    expect(envoyerDirect).toHaveBeenCalledWith(payload);
    expect(mettreEnFile).not.toHaveBeenCalled();
  });

  it('TU-08 met en file uniquement une erreur de transport sans réponse HTTP', async () => {
    envoyerDirect.mockRejectedValue(new ErreurTransportDistribution('Network request failed'));
    mettreEnFile.mockResolvedValue('offline-transport-1');

    const resultat = await distributionsApi.creer(payload);

    expect(envoyerDirect).toHaveBeenCalledTimes(1);
    expect(mettreEnFile).toHaveBeenCalledWith(payload);
    expect(resultat).toMatchObject({
      id: 'offline-transport-1',
      enAttenteSync: true,
      statut_sync: 'en_attente',
    });
  });
});
