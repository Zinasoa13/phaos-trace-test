import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import * as FileSystem from 'expo-file-system/legacy';
import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';
import { authStorage } from './auth.storage';
import { refreshMobileSession } from './auth.api';
import {
  demarrerSynchronisationDistributions,
  envoyerDistributionDirectement,
  ErreurTransportDistribution,
  lireStatutSynchronisation,
  mettreEnFileDistribution,
} from './distribution-sync.service';
import {
  ajouterDistributionEnFile,
  compterDistributionsEnAttente,
  incrementerTentativeDistribution,
  listerDistributionsEnAttente,
  supprimerDistributionDeLaFile,
} from '../database/offline-db';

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
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
}));
jest.mock('react-native', () => ({
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
}));
jest.mock('./auth.storage', () => ({
  authStorage: {
    getAccessToken: jest.fn(),
    getRefreshToken: jest.fn(),
    setAccessToken: jest.fn(),
    setRefreshToken: jest.fn(),
    setUser: jest.fn(),
    clearAuth: jest.fn(),
  },
}));
jest.mock('./auth.api', () => ({ refreshMobileSession: jest.fn() }));
jest.mock('./auth-session', () => ({ getAuthSessionBridge: jest.fn(() => null) }));
jest.mock('../database/offline-db', () => ({
  ajouterDistributionEnFile: jest.fn(),
  compterDistributionsEnAttente: jest.fn(),
  incrementerTentativeDistribution: jest.fn(),
  listerDistributionsEnAttente: jest.fn(),
  supprimerDistributionDeLaFile: jest.fn(),
}));

interface FormDataEntry {
  key: string;
  value: unknown;
}

class MockFormData {
  entries: FormDataEntry[] = [];

  append(key: string, value: unknown): void {
    this.entries.push({ key, value });
  }
}

const originalFormData = globalThis.FormData;
const mockFetch = jest.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
let token = 'jwt-expired';
let pendingCount = 1;
let networkListener: ((state: NetInfoState) => void) | undefined;

const apiResponse = (status: number, body: unknown): Response =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    clone() {
      return this;
    },
  }) as Response;

const payload = {
  produit_id: 'produit-1',
  projet_id: 'projet-1',
  menage_id: 'menage-1',
  canal: 'gratuit' as const,
  statut_paiement: 'non_applicable' as const,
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

const storage = jest.mocked(authStorage);
const refresh = jest.mocked(refreshMobileSession);
const fetchNetwork = jest.mocked(NetInfo.fetch);
const listPending = jest.mocked(listerDistributionsEnAttente);
const removePending = jest.mocked(supprimerDistributionDeLaFile);
const countPending = jest.mocked(compterDistributionsEnAttente);
const addPending = jest.mocked(ajouterDistributionEnFile);

beforeAll(() => {
  globalThis.FormData = MockFormData as unknown as typeof FormData;
  globalThis.fetch = (input, init) => mockFetch(input, init);
});

afterAll(() => {
  globalThis.FormData = originalFormData;
});

beforeEach(() => {
  jest.clearAllMocks();
  token = 'jwt-expired';
  pendingCount = 1;
  networkListener = undefined;
  storage.getAccessToken.mockImplementation(async () => token);
  storage.getRefreshToken.mockResolvedValue('refresh-old');
  storage.setAccessToken.mockImplementation(async (value) => { token = value; });
  storage.setRefreshToken.mockResolvedValue();
  storage.setUser.mockResolvedValue();
  storage.clearAuth.mockResolvedValue();
  refresh.mockResolvedValue(null);
  fetchNetwork.mockResolvedValue({
    isConnected: true,
    isInternetReachable: false,
  } as Awaited<ReturnType<typeof NetInfo.fetch>>);
  jest.mocked(NetInfo.addEventListener).mockImplementation((listener) => {
    networkListener = listener;
    return jest.fn();
  });
  mockFetch.mockReset();
  countPending.mockImplementation(async () => pendingCount);
  addPending.mockImplementation(async () => { pendingCount += 1; });
  removePending.mockImplementation(async () => { pendingCount = 0; });
  listPending.mockResolvedValue([]);
  jest.mocked(FileSystem.deleteAsync).mockResolvedValue(undefined);
  jest.mocked(FileSystem.getInfoAsync).mockResolvedValue({
    exists: true,
  } as Awaited<ReturnType<typeof FileSystem.getInfoAsync>>);
  jest.mocked(FileSystem.copyAsync).mockResolvedValue(undefined);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(Notifications.scheduleNotificationAsync).mockResolvedValue('notification-id');
  jest.mocked(AppState.addEventListener).mockReturnValue({ remove: jest.fn() } as never);
});

describe('distribution-sync.service', () => {
  it('TU-03 renouvelle silencieusement le JWT expiré puis rejoue le POST avec le nouveau token', async () => {
    refresh.mockResolvedValue({
      accessToken: 'jwt-renewed',
      refreshToken: 'refresh-renewed',
    });
    const requestTokens: Array<string | null> = [];
    mockFetch
      .mockImplementationOnce(async (_input, init) => {
        requestTokens.push(new Headers(init?.headers).get('authorization'));
        return apiResponse(401, { message: 'jwt expired' });
      })
      .mockImplementationOnce(async (_input, init) => {
        requestTokens.push(new Headers(init?.headers).get('authorization'));
        return apiResponse(201, { data: { id: 'distribution-1' } });
      });

    const resultat = await envoyerDistributionDirectement(payload);

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(requestTokens).toEqual(['Bearer jwt-expired', 'Bearer jwt-renewed']);
    expect(refresh).toHaveBeenCalledWith('refresh-old');
    expect(resultat.id).toBe('distribution-1');
  });

  it('TU-04 signale la session expirée après échec du renouvellement, sans panne réseau', async () => {
    mockFetch.mockResolvedValue(apiResponse(401, { message: 'jwt expired' }));

    const error = await envoyerDistributionDirectement(payload).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/Session expirée/i);
    expect(error).not.toBeInstanceOf(ErreurTransportDistribution);
    expect(storage.clearAuth).toHaveBeenCalled();
  });

  it('TU-05 remonte un 403 comme erreur d’autorisation, pas comme panne réseau', async () => {
    mockFetch.mockResolvedValue(apiResponse(403, { message: 'Forbidden' }));

    const error = await envoyerDistributionDirectement(payload).catch((caught: unknown) => caught);

    expect((error as Error).message).toMatch(/Accès refusé/i);
    expect(error).not.toBeInstanceOf(ErreurTransportDistribution);
  });

  it('TU-06 conserve le message métier/API d’une réponse 400, 422 ou 500', async () => {
    mockFetch.mockResolvedValue(apiResponse(422, { message: 'Produit déjà distribué' }));

    const error = await envoyerDistributionDirectement(payload).catch((caught: unknown) => caught);

    expect((error as Error).message).toBe('Produit déjà distribué');
    expect(error).not.toBeInstanceOf(ErreurTransportDistribution);
  });

  it('TU-08 classe une erreur réseau sans statut HTTP comme erreur de transport', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network request failed'));

    await expect(envoyerDistributionDirectement(payload)).rejects.toBeInstanceOf(
      ErreurTransportDistribution,
    );
  });

  it('TU-08 persiste la distribution hors ligne et incrémente le compteur en attente', async () => {
    pendingCount = 0;

    const id = await mettreEnFileDistribution(payload);

    expect(id).toMatch(/^dist-/);
    expect(addPending).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        produit_id: payload.produit_id,
        photos: [expect.objectContaining({ uri: expect.stringContaining(id) })],
      }),
    );
    expect(lireStatutSynchronisation().enAttente).toBe(1);
  });

  it('TU-09 rejoue la file à la reconnexion et remet le compteur en attente à zéro', async () => {
    pendingCount = 1;
    fetchNetwork.mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    } as Awaited<ReturnType<typeof NetInfo.fetch>>);
    listPending.mockResolvedValue([
      {
        id: 'offline-distribution-1',
        payload,
        createdAt: '2026-05-12T08:00:00.000Z',
        attempts: 0,
      },
    ]);
    mockFetch.mockResolvedValue(apiResponse(201, { data: { id: 'server-distribution-1' } }));

    const arreter = await demarrerSynchronisationDistributions();
    expect(mockFetch).not.toHaveBeenCalled();
    networkListener?.({
      isConnected: true,
      isInternetReachable: false,
    } as NetInfoState);
    for (let tentative = 0; tentative < 20; tentative += 1) {
      if (mockFetch.mock.calls.length > 0 && !lireStatutSynchronisation().synchronisationEnCours) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    arreter();

    expect(fetchNetwork).toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(removePending).toHaveBeenCalledWith('offline-distribution-1');
    expect(incrementerTentativeDistribution).not.toHaveBeenCalled();
    expect(lireStatutSynchronisation()).toMatchObject({
      enLigne: true,
      enAttente: 0,
      synchronisationEnCours: false,
    });
  });
});
