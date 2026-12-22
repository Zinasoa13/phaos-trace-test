/**
 * Tests unitaires — DolibarrApiClient
 *
 * Stratégie : on mock entièrement @nestjs/axios et @nestjs/config
 * au niveau du module pour éviter les problèmes ESM avec Jest + pnpm.
 *
 * Vérifie :
 * - L'authentification via DOLAPIKEY
 * - Le mécanisme de retry sur erreurs transitoires (5xx, ECONNREFUSED)
 * - Pas de retry sur erreurs non transitoires (4xx)
 * - Les méthodes spécifiques aux tiers
 */

// ─── Mocks de modules ESM ────────────────────────────────────────
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockDelete = jest.fn();

jest.mock('@nestjs/axios', () => ({
  HttpService: jest.fn().mockImplementation(() => ({
    get: mockGet,
    post: mockPost,
    put: mockPut,
    delete: mockDelete,
  })),
  HttpModule: { register: jest.fn().mockReturnValue({}) },
}));

jest.mock('@nestjs/config', () => ({
  ConfigService: jest.fn().mockImplementation(() => ({
    get: jest.fn(),
  })),
  registerAs: jest.fn(),
}));

jest.mock('@nestjs/common', () => {
  const actual = jest.requireActual('@nestjs/common');
  return {
    ...actual,
    Logger: jest.fn().mockImplementation(() => ({
      log: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
    })),
  };
});

import { of, throwError } from 'rxjs';
import { DolibarrApiClient } from '../infrastructure/dolibarr-api.client';

// ─── Helper ──────────────────────────────────────────────────────
const makeResponse = <T>(data: T, status = 200) => ({ data, status, statusText: 'OK', headers: {}, config: {} });

const TEST_BASE_URL = 'http://localhost:8081/api/index.php';
const TEST_API_KEY = 'test-api-key-12345';

function createClient(overrides?: Record<string, any>): DolibarrApiClient {
  const configMap: Record<string, any> = {
    'dolibarr.apiUrl': TEST_BASE_URL,
    'dolibarr.apiKey': TEST_API_KEY,
    'dolibarr.timeout': 5000,
    'dolibarr.maxRetries': 2,
    'dolibarr.retryDelayMs': 10, // Rapide pour les tests
    ...overrides,
  };

  const configService = { get: jest.fn((key: string) => configMap[key]) } as any;
  const httpService = {
    get: mockGet,
    post: mockPost,
    put: mockPut,
    delete: mockDelete,
  } as any;

  return new DolibarrApiClient(httpService, configService);
}

describe('DolibarrApiClient', () => {
  let client: DolibarrApiClient;

  beforeEach(() => {
    jest.clearAllMocks();
    client = createClient();
  });

  // ─── Authentification ──────────────────────────────────────────

  describe('authentification DOLAPIKEY', () => {
    it('ne duplique pas le préfixe API dans la base et dans le chemin', async () => {
      client = createClient({
        'dolibarr.apiUrl': 'http://localhost:8081/api/index.php/api/index.php/',
      });

      mockGet.mockReturnValue(of(makeResponse({ success: true })));

      await client.get('/api/index.php/products');

      expect(mockGet).toHaveBeenCalledWith(
        'http://localhost:8081/api/index.php/products',
        expect.any(Object),
      );
    });

    it('supprime une fiche par son ID avec un seul préfixe API', async () => {
      mockDelete.mockReturnValue(of(makeResponse(undefined)));

      await client.delete('/api/index.php/products/42');

      expect(mockDelete).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/products/42`,
        expect.objectContaining({
          headers: expect.objectContaining({ DOLAPIKEY: TEST_API_KEY }),
        }),
      );
    });

    it("devrait envoyer l'en-tête DOLAPIKEY dans chaque requête GET", async () => {
      mockGet.mockReturnValue(of(makeResponse({ success: true })));

      await client.get('/test');

      expect(mockGet).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/test`,
        expect.objectContaining({
          headers: expect.objectContaining({
            DOLAPIKEY: TEST_API_KEY,
          }),
        }),
      );
    });

    it("devrait envoyer l'en-tête DOLAPIKEY dans chaque requête POST", async () => {
      mockPost.mockReturnValue(of(makeResponse('123')));

      await client.post('/thirdparties', { name: 'Test' });

      expect(mockPost).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/thirdparties`,
        { name: 'Test' },
        expect.objectContaining({
          headers: expect.objectContaining({
            DOLAPIKEY: TEST_API_KEY,
          }),
        }),
      );
    });
  });

  describe('entrepôts et mouvements de stock', () => {
    it('crée un entrepôt Dolibarr et retourne son identifiant', async () => {
      mockGet.mockReturnValueOnce(of(makeResponse([])));
      mockPost.mockReturnValueOnce(of(makeResponse({ id: 21 })));

      await expect(
        client.creerEntrepot({
          ref: 'WH-NORD',
          label: 'Dépôt Nord',
          statut: 1,
        }),
      ).resolves.toEqual({ id: '21', cree: true });

      expect(mockPost).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/warehouses`,
        { ref: 'WH-NORD', label: 'Dépôt Nord', statut: 1 },
        expect.objectContaining({
          headers: expect.objectContaining({ DOLAPIKEY: TEST_API_KEY }),
        }),
      );
    });

    it('ne crée pas deux fois un mouvement déjà enregistré', async () => {
      mockGet.mockReturnValueOnce(
        of(makeResponse([{ movementcode: 'PHAOS-WH-NORD-0-OUT' }])),
      );

      await client.creerMouvementStock({
        product_id: 8,
        warehouse_id: 1,
        qty: -3,
        type: 2,
        movementcode: 'PHAOS-WH-NORD-0-OUT',
        label: 'Mouvement sortant',
      });

      expect(mockPost).not.toHaveBeenCalled();
    });
  });

  // ─── Retry sur erreurs transitoires ────────────────────────────

  describe('retry sur erreurs transitoires', () => {
    it("devrait retenter en cas d'erreur 500 et réussir au 2ème essai", async () => {
      const error500 = {
        response: { status: 500, data: 'Internal Server Error' },
        message: '500 Server Error',
        code: undefined,
      };

      mockGet
        .mockReturnValueOnce(throwError(() => error500))
        .mockReturnValueOnce(of(makeResponse({ ok: true })));

      const result = await client.get('/test-retry');

      expect(result).toEqual({ ok: true });
      expect(mockGet).toHaveBeenCalledTimes(2);
    });

    it("devrait retenter en cas d'erreur ECONNREFUSED", async () => {
      const errorConn = {
        message: 'connect ECONNREFUSED',
        code: 'ECONNREFUSED',
        response: undefined,
      };

      mockPost
        .mockReturnValueOnce(throwError(() => errorConn))
        .mockReturnValueOnce(of(makeResponse('42')));

      const result = await client.post('/thirdparties', { name: 'Test' });

      expect(result).toBe('42');
      expect(mockPost).toHaveBeenCalledTimes(2);
    });

    it('devrait échouer définitivement après le nombre max de retries', async () => {
      const error503 = {
        response: { status: 503, data: 'Service Unavailable' },
        message: '503 Unavailable',
        code: undefined,
      };

      mockGet.mockReturnValue(throwError(() => error503));

      await expect(client.get('/toujours-en-panne')).rejects.toMatchObject({
        message: '503 Unavailable',
      });

      // 1 essai initial + 2 retries = 3 appels
      expect(mockGet).toHaveBeenCalledTimes(3);
    });
  });

  // ─── Pas de retry sur erreurs non transitoires ─────────────────

  describe('pas de retry sur erreurs non transitoires', () => {
    it("ne devrait PAS retenter en cas d'erreur 400 Bad Request", async () => {
      const error400 = {
        response: { status: 400, data: 'Bad Request' },
        message: '400 Bad Request',
        code: undefined,
      };

      mockPost.mockReturnValue(throwError(() => error400));

      await expect(client.post('/thirdparties', {})).rejects.toMatchObject({
        message: '400 Bad Request',
      });

      expect(mockPost).toHaveBeenCalledTimes(1);
    });

    it("ne devrait PAS retenter en cas d'erreur 404", async () => {
      const error404 = {
        response: { status: 404, data: 'Not Found' },
        message: '404 Not Found',
        code: undefined,
      };

      mockGet.mockReturnValue(throwError(() => error404));

      await expect(client.get('/inconnu')).rejects.toMatchObject({
        message: '404 Not Found',
      });

      expect(mockGet).toHaveBeenCalledTimes(1);
    });
  });

  // ─── Méthodes tiers ────────────────────────────────────────────

  describe('rechercherTiers', () => {
    it('devrait retourner les tiers trouvés', async () => {
      const tiers = [{ id: '1', name: 'PHAOS' }];
      mockGet.mockReturnValue(of(makeResponse(tiers)));

      const result = await client.rechercherTiers('PHAOS');

      expect(result).toEqual(tiers);
    });

    it('devrait retourner un tableau vide sur 404 (aucun résultat)', async () => {
      const error404 = {
        response: { status: 404, data: 'No thirdparty found' },
        message: 'Request failed with status code 404',
        code: undefined,
      };
      mockGet.mockReturnValue(throwError(() => error404));

      const result = await client.rechercherTiers('Introuvable');

      expect(result).toEqual([]);
    });
  });

  describe('creerTiers', () => {
    it('devrait créer un tiers et retourner son id sous forme de string', async () => {
      mockPost.mockReturnValue(of(makeResponse(42)));

      const result = await client.creerTiers({
        name: 'Test Entreprise',
        client: 1,
        fournisseur: 0,
      });

      expect(result).toBe('42');
    });
  });

  describe('getTiers', () => {
    it('devrait récupérer un tiers par id', async () => {
      const tiers = { id: '10', name: 'Mon Tiers' };
      mockGet.mockReturnValue(of(makeResponse(tiers)));

      const result = await client.getTiers('10');

      expect(result).toEqual(tiers);
    });
  });
});
