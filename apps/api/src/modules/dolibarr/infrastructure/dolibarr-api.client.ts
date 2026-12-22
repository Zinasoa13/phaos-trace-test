import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosRequestConfig, AxiosError } from 'axios';
import { decrireCorpsErreurDolibarr } from './dolibarr-error-response';
import {
  CreateTiersDto,
  TiersDolibarr,
} from '../domain/dolibarr-gateway.interface';

export interface FicheProduitDolibarr {
  id?: number | string;
  ref?: string;
  label?: string;
  description?: string;
  price?: number | string;
  price_ttc?: number | string;
  price_base_type?: string;
  stock_reel?: number | string;
  array_options?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface EntrepotDolibarrPayload {
  ref: string;
  label: string;
  description?: string;
  statut: number;
}

export interface MouvementStockDolibarrPayload {
  product_id: number;
  warehouse_id: number;
  qty: number;
  type: number;
  movementcode: string;
  label: string;
}

export interface EntrepotDolibarrResultat {
  id: string;
  cree: boolean;
}

/**
 * Client HTTP bas-niveau pour l'API REST Dolibarr.
 *
 * Fonctionnalités :
 * - Authentification via en-tête DOLAPIKEY
 * - Timeout configurable
 * - Mécanisme de retry avec back-off exponentiel pour les erreurs transitoires
 * - Coupe-circuit : si Dolibarr est injoignable, les appels suivants échouent
 *   immédiatement pendant quelques secondes au lieu d'attendre chacun leur
 *   délai d'expiration et leurs tentatives (boucles sur des centaines de
 *   produits). S'applique à tous les appels Dolibarr de l'application, car
 *   l'instance HTTP est partagée avec DolibarrService.
 * - Journalisation complète des échanges
 */
@Injectable()
export class DolibarrApiClient {
  private readonly logger = new Logger(DolibarrApiClient.name);

  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeout: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;

  /** Erreurs de connexion qui signalent un serveur Dolibarr injoignable. */
  private static readonly ERREURS_INJOIGNABLE: ReadonlySet<string> = new Set([
    'ECONNREFUSED',
    'ENOTFOUND',
    'EAI_AGAIN',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'ETIMEDOUT',
  ]);
  /** Code de l'erreur levée sans appel réseau quand le coupe-circuit est ouvert. */
  static readonly CODE_INDISPONIBLE = 'EDOLIBARR_INDISPONIBLE';
  private static readonly DUREE_COUPURE_MS = 15_000;
  private indisponibleJusqua = 0;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    // Lecture de la configuration centralisée (dolibarr namespace) ou fallback env direct
    const configuredBaseUrl = (
      this.configService.get<string>('dolibarr.apiUrl') ||
      this.configService.get<string>('DOLIBARR_API_URL') ||
      ''
    )
      .trim()
      .replace(/\/+$/, '');
    const serverBaseUrl = configuredBaseUrl
      .replace(/(?:\/api\/index\.php)+$/i, '')
      .replace(/\/+$/, '');
    this.baseUrl = serverBaseUrl ? `${serverBaseUrl}/api/index.php` : '';

    this.apiKey =
      this.configService.get<string>('dolibarr.apiKey') ||
      this.configService.get<string>('DOLIBARR_API_KEY') ||
      '';

    this.timeout = this.configService.get<number>('dolibarr.timeout') || 10000;

    this.maxRetries =
      this.configService.get<number>('dolibarr.maxRetries') || 3;

    this.retryDelayMs =
      this.configService.get<number>('dolibarr.retryDelayMs') || 1000;

    // Vérification de la configuration
    if (!this.baseUrl) {
      this.logger.error('DOLIBARR_API_URL est manquante dans la configuration');
    }

    if (!this.apiKey) {
      this.logger.error('DOLIBARR_API_KEY est manquante dans la configuration');
    }

    // Logs de diagnostic (sans afficher la clé API)
    this.logger.log(`Dolibarr URL chargée : ${this.baseUrl}`);
    this.logger.log(`Clé API présente : ${this.apiKey ? 'OUI' : 'NON'}`);
    this.logger.log(
      `Timeout : ${this.timeout}ms | Max retries : ${this.maxRetries} | Délai retry : ${this.retryDelayMs}ms`,
    );

    this.installerCoupeCircuit();
  }

  // ─── Coupe-circuit ────────────────────────────────────────────

  private estUrlDolibarr(url?: string): boolean {
    if (!url || !this.baseUrl) return false;
    const racine = this.baseUrl.replace(/\/api\/index\.php$/i, '');
    return url.startsWith(racine);
  }

  private installerCoupeCircuit(): void {
    const axios = this.httpService?.axiosRef;
    if (!axios?.interceptors) return; // instance simulée (tests unitaires)
    axios.interceptors.request.use((config) => {
      if (
        this.indisponibleJusqua > Date.now() &&
        this.estUrlDolibarr(config.url)
      ) {
        const erreur = new Error(
          'Dolibarr momentanément injoignable (nouvel essai dans quelques secondes).',
        ) as Error & { code?: string; config?: unknown };
        erreur.code = DolibarrApiClient.CODE_INDISPONIBLE;
        erreur.config = config;
        return Promise.reject(erreur);
      }
      return config;
    });
    axios.interceptors.response.use(
      (reponse) => {
        if (this.estUrlDolibarr(reponse.config?.url)) {
          this.indisponibleJusqua = 0;
        }
        return reponse;
      },
      (error: AxiosError) => {
        const code = error?.code ?? '';
        if (
          !error?.response &&
          DolibarrApiClient.ERREURS_INJOIGNABLE.has(code) &&
          this.estUrlDolibarr(error.config?.url)
        ) {
          if (this.indisponibleJusqua <= Date.now()) {
            this.logger.warn(
              `Dolibarr injoignable (${code}) : appels suspendus ${DolibarrApiClient.DUREE_COUPURE_MS / 1000} s.`,
            );
          }
          this.indisponibleJusqua =
            Date.now() + DolibarrApiClient.DUREE_COUPURE_MS;
        }
        return Promise.reject(error);
      },
    );
  }

  private circuitOuvert(): boolean {
    return this.indisponibleJusqua > Date.now();
  }

  // ─── Helpers privés ───────────────────────────────────────────

  /** En-têtes d'authentification Dolibarr */
  private getHeaders(): Record<string, string> {
    if (!this.baseUrl || !this.apiKey) {
      throw new Error(
        'URL Dolibarr ou clé API manquante dans la configuration',
      );
    }

    return {
      DOLAPIKEY: this.apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
  }

  private construireUrl(path: string): string {
    const cheminApi = path
      .trim()
      .replace(/^\/+/, '')
      .replace(/^(?:api\/index\.php\/?)+/i, '');
    return cheminApi ? `${this.baseUrl}/${cheminApi}` : this.baseUrl;
  }

  /**
   * Détermine si une erreur est transitoire et peut être retentée
   */
  private isTransientError(
    error: AxiosError,
    methode: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
  ): boolean {
    // Dolibarr déclaré injoignable : inutile d'attendre pour réessayer.
    if (this.circuitOuvert()) return false;

    // Pas de réponse du serveur (réseau, timeout, DNS)
    if (!error.response) {
      const code = error.code || '';
      return [
        'ECONNREFUSED',
        'ECONNRESET',
        'ETIMEDOUT',
        'ENOTFOUND',
        'EAI_AGAIN',
      ].includes(code);
    }

    // Erreurs serveur 5xx. Pas de nouvel essai pour un POST : la création a
    // pu aboutir côté Dolibarr malgré l'erreur (risque de doublon).
    if (methode === 'POST') return false;
    const status = error.response.status;
    return status >= 500 && status < 600;
  }

  /**
   * Attend un délai avec back-off exponentiel
   */
  private delay(attempt: number): Promise<void> {
    const ms = this.retryDelayMs * Math.pow(2, attempt);
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Gestion centralisée des erreurs HTTP Dolibarr
   */
  private handleError(error: unknown, context: string): never {
    const axiosError = error as AxiosError<unknown> & { message?: string };
    const status = axiosError.response?.status;
    const responseData = axiosError.response?.data;

    // Coupe-circuit ouvert : l'indisponibilité est déjà signalée une fois.
    if (axiosError.code === DolibarrApiClient.CODE_INDISPONIBLE) {
      this.logger.debug(`${context} : Dolibarr momentanément injoignable.`);
      throw error;
    }

    this.logger.error(
      `${context} : ${axiosError.message ?? 'erreur inconnue'}`,
    );

    if (status) {
      this.logger.error(`Code HTTP Dolibarr : ${status}`);
    }

    if (responseData) {
      this.logger.error(
        `Réponse Dolibarr : ${decrireCorpsErreurDolibarr(responseData)}`,
      );
    }

    if (!axiosError.response) {
      this.logger.error(
        'Aucune réponse HTTP reçue. Vérifie la connexion à Dolibarr.',
      );
    }

    throw error;
  }

  // ─── Méthodes HTTP génériques avec retry ──────────────────────

  /**
   * Exécute une requête GET avec retry automatique
   */
  async get<T = unknown>(
    path: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<T> {
    const url = this.construireUrl(path);
    const config: AxiosRequestConfig = {
      headers: this.getHeaders(),
      params,
      timeout: this.timeout,
    };

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          this.logger.warn(
            `Retry ${attempt}/${this.maxRetries} pour GET ${path}`,
          );
        }

        const response = await firstValueFrom(
          this.httpService.get<T>(url, config),
        );

        this.logger.debug(`GET ${path} → ${response.status}`);
        return response.data;
      } catch (error) {
        if (
          attempt < this.maxRetries &&
          this.isTransientError(error as AxiosError)
        ) {
          this.logger.warn(
            `Erreur transitoire GET ${path} (tentative ${attempt + 1}/${this.maxRetries}) : ${(error as Error).message}`,
          );
          await this.delay(attempt);
          continue;
        }

        this.handleError(error, `Erreur GET ${path}`);
      }
    }

    // Ne devrait jamais arriver — sécurité TypeScript
    throw new Error(`Échec GET ${path} après ${this.maxRetries} tentatives`);
  }

  /**
   * Exécute une requête POST avec retry automatique
   */
  async post<T = unknown, TBody = unknown>(
    path: string,
    data?: TBody,
  ): Promise<T> {
    const url = this.construireUrl(path);
    const config: AxiosRequestConfig = {
      headers: this.getHeaders(),
      timeout: this.timeout,
    };

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          this.logger.warn(
            `Retry ${attempt}/${this.maxRetries} pour POST ${path}`,
          );
        }

        const response = await firstValueFrom(
          this.httpService.post<T>(url, data, config),
        );

        this.logger.debug(`POST ${path} → ${response.status}`);
        return response.data;
      } catch (error) {
        if (
          attempt < this.maxRetries &&
          this.isTransientError(error as AxiosError, 'POST')
        ) {
          this.logger.warn(
            `Erreur transitoire POST ${path} (tentative ${attempt + 1}/${this.maxRetries}) : ${(error as Error).message}`,
          );
          await this.delay(attempt);
          continue;
        }

        this.handleError(error, `Erreur POST ${path}`);
      }
    }

    throw new Error(`Échec POST ${path} après ${this.maxRetries} tentatives`);
  }

  /**
   * Exécute une requête PUT avec retry automatique
   */
  async put<T = unknown, TBody = unknown>(
    path: string,
    data?: TBody,
  ): Promise<T> {
    const url = this.construireUrl(path);
    const config: AxiosRequestConfig = {
      headers: this.getHeaders(),
      timeout: this.timeout,
    };

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          this.logger.warn(
            `Retry ${attempt}/${this.maxRetries} pour PUT ${path}`,
          );
        }

        const response = await firstValueFrom(
          this.httpService.put<T>(url, data, config),
        );

        this.logger.debug(`PUT ${path} → ${response.status}`);
        return response.data;
      } catch (error) {
        if (
          attempt < this.maxRetries &&
          this.isTransientError(error as AxiosError, 'PUT')
        ) {
          this.logger.warn(
            `Erreur transitoire PUT ${path} (tentative ${attempt + 1}/${this.maxRetries}) : ${(error as Error).message}`,
          );
          await this.delay(attempt);
          continue;
        }

        this.handleError(error, `Erreur PUT ${path}`);
      }
    }

    throw new Error(`Échec PUT ${path} après ${this.maxRetries} tentatives`);
  }

  /** Exécute une requête DELETE avec retry sur les erreurs transitoires. */
  async delete<T = unknown>(path: string): Promise<T> {
    const url = this.construireUrl(path);
    const config: AxiosRequestConfig = {
      headers: this.getHeaders(),
      timeout: this.timeout,
    };

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          this.logger.warn(
            `Retry ${attempt}/${this.maxRetries} pour DELETE ${path}`,
          );
        }

        const response = await firstValueFrom(
          this.httpService.delete<T>(url, config),
        );

        this.logger.debug(`DELETE ${path} → ${response.status}`);
        return response.data;
      } catch (error) {
        if (
          attempt < this.maxRetries &&
          this.isTransientError(error as AxiosError, 'DELETE')
        ) {
          this.logger.warn(
            `Erreur transitoire DELETE ${path} (tentative ${attempt + 1}/${this.maxRetries}) : ${(error as Error).message}`,
          );
          await this.delay(attempt);
          continue;
        }

        this.handleError(error, `Erreur DELETE ${path}`);
      }
    }

    throw new Error(`Échec DELETE ${path} après ${this.maxRetries} tentatives`);
  }

  // ─── Méthodes métier existantes (compatibilité) ───────────────

  /**
   * Récupération des produits depuis Dolibarr
   */
  async getProducts(limit = 5, page = 0) {
    return this.get('/products', { limit, page });
  }

  /** Récupère une fiche produit Dolibarr par son identifiant. */
  async recupererFicheProduit(
    idProduitDolibarr: string,
  ): Promise<FicheProduitDolibarr> {
    const id = idProduitDolibarr.trim();
    if (!id) {
      throw new Error('Identifiant produit Dolibarr manquant');
    }
    return this.get<FicheProduitDolibarr>(
      `/products/${encodeURIComponent(id)}`,
    );
  }

  /**
   * Récupération des mouvements de stock depuis Dolibarr
   */
  async getStockMovements(warehouseId: number) {
    return this.get('/stockmovements', {
      sqlfilters: `fk_entrepot:eq:${warehouseId}`,
    });
  }

  async creerEntrepot(
    payload: EntrepotDolibarrPayload,
  ): Promise<EntrepotDolibarrResultat> {
    const entrepots = await this.get<Array<Record<string, unknown>>>(
      '/warehouses',
      { sqlfilters: `(t.ref:=:'${payload.ref}')`, limit: 100 },
    );
    const existant = Array.isArray(entrepots)
      ? entrepots.find((entrepot) => entrepot.ref === payload.ref)
      : undefined;
    const idExistant = existant?.id ?? existant?.rowid;
    if (typeof idExistant === 'number' || typeof idExistant === 'string') {
      const id = String(idExistant);
      await this.mettreAJourEntrepot(id, payload);
      return { id, cree: false };
    }

    const reponse = await this.post<unknown, EntrepotDolibarrPayload>(
      '/warehouses',
      payload,
    );
    if (
      typeof reponse === 'number' ||
      (typeof reponse === 'string' && reponse.trim())
    ) {
      return { id: String(reponse), cree: true };
    }
    if (reponse && typeof reponse === 'object') {
      const objet = reponse as Record<string, unknown>;
      const id = objet.id ?? objet.rowid;
      if (typeof id === 'number' || (typeof id === 'string' && id.trim())) {
        return { id: String(id), cree: true };
      }
    }
    throw new Error(
      'Réponse Dolibarr invalide : identifiant de l’entrepôt introuvable.',
    );
  }

  async mettreAJourEntrepot(
    id: string,
    payload: EntrepotDolibarrPayload,
  ): Promise<void> {
    await this.put(`/warehouses/${encodeURIComponent(id)}`, payload);
  }

  async creerMouvementStock(
    payload: MouvementStockDolibarrPayload,
  ): Promise<void> {
    const mouvements = await this.get<Array<Record<string, unknown>>>(
      '/stockmovements',
      {
        sqlfilters: `(t.inventorycode:=:'${payload.movementcode}')`,
        limit: 1,
      },
    );
    if (
      Array.isArray(mouvements) &&
      mouvements.length > 0
    ) {
      return;
    }
    await this.post('/stockmovements', payload);
  }

  async supprimerEntrepot(id: string): Promise<void> {
    await this.delete(`/warehouses/${encodeURIComponent(id)}`);
  }

  // ─── Méthodes Tiers / Thirdparties ────────────────────────────

  /**
   * Recherche des tiers par nom dans Dolibarr
   * @param nom - Nom ou raison sociale à rechercher
   * @returns Liste des tiers correspondants
   */
  async rechercherTiers(nom: string): Promise<TiersDolibarr[]> {
    try {
      const result = await this.get<TiersDolibarr[]>('/thirdparties', {
        sqlfilters: `(t.nom:like:'%${nom}%')`,
        limit: 100,
      });
      this.logger.log(
        `Recherche tiers « ${nom} » : ${Array.isArray(result) ? result.length : 0} résultat(s)`,
      );
      return Array.isArray(result) ? result : [];
    } catch (error: unknown) {
      // Dolibarr renvoie 404 quand aucun résultat
      const statut = (error as AxiosError).response?.status;
      if (statut === 404) {
        this.logger.log(`Recherche tiers « ${nom} » : aucun résultat`);
        return [];
      }
      throw error;
    }
  }

  /**
   * Récupère un tiers par son identifiant Dolibarr
   * @param id - Identifiant du tiers
   */
  async getTiers(id: string): Promise<TiersDolibarr> {
    this.logger.log(`Récupération du tiers Dolibarr id=${id}`);
    return this.get<TiersDolibarr>(`/thirdparties/${id}`);
  }

  /**
   * Dolibarr renvoie selon les versions l'id brut, une chaîne ou un objet
   * contenant `id` / `rowid`. On normalise toujours vers une chaîne.
   */
  private extraireIdTiers(reponse: unknown): string {
    const lire = (valeur: unknown): string | undefined => {
      if (typeof valeur === 'string' && valeur.trim()) return valeur.trim();
      if (typeof valeur === 'number' && Number.isFinite(valeur))
        return String(valeur);
      return undefined;
    };

    const direct = lire(reponse);
    if (direct) return direct;

    if (reponse && typeof reponse === 'object') {
      const objet = reponse as Record<string, unknown>;
      const id = lire(objet.id) ?? lire(objet.rowid);
      if (id) return id;
    }

    throw new Error(
      'Réponse Dolibarr invalide : identifiant du tiers introuvable',
    );
  }

  /**
   * Crée un nouveau tiers dans Dolibarr
   * @param data - Données du tiers
   * @returns L'identifiant (id) du tiers créé
   */
  async creerTiers(data: CreateTiersDto): Promise<string> {
    this.logger.log(
      `Création tiers Dolibarr : « ${data.name} » (client=${data.client}, fournisseur=${data.fournisseur})`,
    );

    const reponse = await this.post<unknown, CreateTiersDto>(
      '/thirdparties',
      data,
    );
    const idStr = this.extraireIdTiers(reponse);

    this.logger.log(`Tiers créé avec succès — id Dolibarr : ${idStr}`);
    return idStr;
  }

  /**
   * Supprime un tiers. Dolibarr refuse la suppression d'un tiers qui porte
   * déjà des objets (factures, commandes, contacts…) : l'appel échoue alors.
   * @param id - Identifiant du tiers
   */
  async supprimerTiers(id: string): Promise<void> {
    const idTiers = String(id).trim();
    if (!idTiers) {
      throw new Error('Identifiant du tiers Dolibarr manquant');
    }
    this.logger.log(`Suppression du tiers Dolibarr id=${idTiers}`);
    await this.delete(`/thirdparties/${encodeURIComponent(idTiers)}`);
  }

  /**
   * Met à jour un tiers existant dans Dolibarr
   * @param id - Identifiant du tiers
   * @param data - Champs à mettre à jour
   * @returns L'identifiant du tiers mis à jour
   */
  async modifierTiers(
    id: string,
    data: Partial<CreateTiersDto>,
  ): Promise<string> {
    const idTiers = String(id).trim();
    if (!idTiers) {
      throw new Error('Identifiant du tiers Dolibarr manquant');
    }

    this.logger.log(`Mise à jour du tiers Dolibarr id=${idTiers}`);
    const reponse = await this.put<unknown, Partial<CreateTiersDto>>(
      `/thirdparties/${encodeURIComponent(idTiers)}`,
      data,
    );

    try {
      return this.extraireIdTiers(reponse);
    } catch {
      // Dolibarr répond parfois uniquement par un corps de succès sans identifiant.
      return idTiers;
    }
  }
}
