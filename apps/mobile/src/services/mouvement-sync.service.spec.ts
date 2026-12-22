import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import * as FileSystem from 'expo-file-system/legacy';
import {
  ajouterMouvementEnFile,
  compterMouvementsEnAttente,
  incrementerTentativeMouvement,
  listerMouvementsEnAttente,
  marquerElementsTraites,
  supprimerElementsTraites,
  supprimerMouvementDeLaFile,
} from '../database/offline-db';
import { ErreurApi } from './mouvement-http';
import {
  enregistrerGestionnaireMouvement,
  estResultatEnAttente,
  executerOuMettreEnFile,
  lireStatutMouvements,
  synchroniserMouvements,
} from './mouvement-sync.service';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => jest.fn()) },
}));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: '/mock/',
  getInfoAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(),
  deleteAsync: jest.fn(),
  copyAsync: jest.fn(),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('./api-client', () => ({ authenticatedFetch: jest.fn() }));
jest.mock('./api-base', () => ({
  detecterBaseApi: jest.fn(() => Promise.resolve(null)),
  invaliderBaseApi: jest.fn(),
}));
jest.mock('../database/offline-db', () => ({
  ajouterMouvementEnFile: jest.fn(),
  compterMouvementsEnAttente: jest.fn(),
  incrementerTentativeMouvement: jest.fn(),
  listerMouvementsEnAttente: jest.fn(),
  marquerElementsTraites: jest.fn(),
  supprimerElementsTraites: jest.fn(),
  supprimerMouvementDeLaFile: jest.fn(),
}));

const envoyer = jest.fn<(payload: unknown) => Promise<unknown>>();
const mockedFs = FileSystem as jest.Mocked<typeof FileSystem>;

const payloadSav = {
  numero_serie: 'NS-1',
  photos: [{ id: 'p1', uri: 'file:///cache/photo.jpg', type_mime: 'image/jpeg' }],
};

function file(payload: unknown, id = 'mvt-1') {
  return [{ id, type: 'SAV_RETOUR', payload, createdAt: '2026-12-01', attempts: 0, derniereErreur: null }];
}

beforeEach(() => {
  jest.clearAllMocks();
  enregistrerGestionnaireMouvement('SAV_RETOUR', {
    envoyer,
    elementsTraites: (payload: any) => [{ type: 'numero_serie', ids: [payload.numero_serie] }],
  });
  (mockedFs.getInfoAsync as jest.Mock<any>).mockResolvedValue({ exists: true });
  (compterMouvementsEnAttente as jest.Mock<any>).mockResolvedValue(0);
  (listerMouvementsEnAttente as jest.Mock<any>).mockResolvedValue([]);
});

describe('file hors ligne des mouvements', () => {
  it('envoie directement quand le réseau fonctionne', async () => {
    envoyer.mockResolvedValue({ success: true });
    const resultat = await executerOuMettreEnFile('SAV_RETOUR', payloadSav);
    expect(resultat).toEqual({ success: true });
    expect(ajouterMouvementEnFile).not.toHaveBeenCalled();
  });

  it('met en file, copie les photos et masque l’élément quand le réseau est coupé', async () => {
    envoyer.mockRejectedValue(new Error('Network request failed'));
    (compterMouvementsEnAttente as jest.Mock<any>).mockResolvedValue(1);

    const resultat = await executerOuMettreEnFile('SAV_RETOUR', payloadSav);

    expect(estResultatEnAttente(resultat)).toBe(true);
    expect(mockedFs.copyAsync).toHaveBeenCalledTimes(1);
    const [, type, stocke] = (ajouterMouvementEnFile as jest.Mock<any>).mock.calls[0] as [
      string,
      string,
      typeof payloadSav,
    ];
    expect(type).toBe('SAV_RETOUR');
    expect(stocke.photos[0].uri).toMatch(/^\/mock\/mouvement-queue\/mvt-.*_0\.jpg$/);
    expect(marquerElementsTraites).toHaveBeenCalledWith('numero_serie', ['NS-1'], 'pending');
    expect(lireStatutMouvements().enAttente).toBe(1);
  });

  it('ne met pas en file un refus de l’API', async () => {
    envoyer.mockRejectedValue(new ErreurApi(400, 'Motif obligatoire'));
    await expect(executerOuMettreEnFile('SAV_RETOUR', payloadSav)).rejects.toThrow('Motif obligatoire');
    expect(ajouterMouvementEnFile).not.toHaveBeenCalled();
  });

  it('rejoue la file et supprime le mouvement et ses fichiers', async () => {
    const stocke = { ...payloadSav, photos: [{ id: 'p1', uri: '/mock/mouvement-queue/mvt-1_0.jpg' }] };
    (listerMouvementsEnAttente as jest.Mock<any>).mockResolvedValue(file(stocke));
    envoyer.mockResolvedValue({ success: true });

    await synchroniserMouvements(true);

    expect(envoyer).toHaveBeenCalledWith(stocke);
    expect(supprimerMouvementDeLaFile).toHaveBeenCalledWith('mvt-1');
    expect(mockedFs.deleteAsync).toHaveBeenCalledWith('/mock/mouvement-queue/mvt-1_0.jpg', { idempotent: true });
  });

  it('s’arrête et conserve la file si le réseau est encore coupé', async () => {
    (listerMouvementsEnAttente as jest.Mock<any>).mockResolvedValue([
      ...file(payloadSav, 'mvt-1'),
      ...file(payloadSav, 'mvt-2'),
    ]);
    envoyer.mockRejectedValue(new Error('Network request failed'));

    await synchroniserMouvements(true);

    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(incrementerTentativeMouvement).toHaveBeenCalledWith('mvt-1', 'Network request failed');
    expect(supprimerMouvementDeLaFile).not.toHaveBeenCalled();
  });

  it('abandonne un mouvement refusé définitivement (409) et retire son masquage', async () => {
    (listerMouvementsEnAttente as jest.Mock<any>).mockResolvedValue(file(payloadSav));
    envoyer.mockRejectedValue(new ErreurApi(409, 'Produit déjà traité'));

    await synchroniserMouvements(true);

    expect(supprimerMouvementDeLaFile).toHaveBeenCalledWith('mvt-1');
    expect(supprimerElementsTraites).toHaveBeenCalledWith('numero_serie', ['NS-1'], 'pending');
    expect(lireStatutMouvements().dernierErreur).toContain('Produit déjà traité');
  });

  it('conserve un mouvement en cas d’erreur serveur (500) ou de session expirée (401)', async () => {
    (listerMouvementsEnAttente as jest.Mock<any>).mockResolvedValue(file(payloadSav));
    for (const status of [500, 401]) {
      envoyer.mockRejectedValueOnce(new ErreurApi(status, 'Erreur'));
      await synchroniserMouvements(true);
    }
    expect(supprimerMouvementDeLaFile).not.toHaveBeenCalled();
    expect(incrementerTentativeMouvement).toHaveBeenCalledTimes(2);
  });
});
