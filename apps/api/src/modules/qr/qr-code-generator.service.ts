import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as QRCode from 'qrcode';

export interface QrOptions {
  /** Largeur en pixels du rendu PNG (défaut : 1024 pour qualité HD d'impression) */
  largeur?: number;
  /** Marge blanche en modules QR (défaut : 2) */
  marge?: number;
  /** Clé secrète de signature HMAC spécifique (optionnelle) */
  secret?: string;
  /** Timestamp d'émission personnalisé (optionnel) */
  timestamp?: number;
  /** URL de base de vérification (défaut : https://trace.phaos.org/v) */
  baseUrl?: string;
}

export interface ResultatGenerationQr {
  /** Numéro de série du produit rattaché */
  numero_serie: string;
  /** Empreinte cryptographique de contrôle (HMAC-SHA256 hexadécimal tronqué à 32 car.) */
  signature: string;
  /** Charge utile textuelle finale encodée dans la matrice QR */
  payload: string;
  /** Flux binaire de l'image PNG haute résolution pour impression */
  png_buffer: Buffer;
  /** Rendu vectoriel SVG pour affichage Web scalable */
  svg_string: string;
  /** Niveau de correction d'erreur (toujours 'H' pour tolérer jusqu'à 30% d'obstruction) */
  niveau_correction: 'H';
  /** Dimensions en pixels de l'image matricielle */
  largeur_px: number;
  /** Date et heure de génération */
  date_generation: Date;
}

export interface ResultatVerificationPayload {
  valide: boolean;
  numero_serie?: string;
  timestamp?: number;
  signature?: string;
  erreur?: string;
}

@Injectable()
export class QrCodeGeneratorService {
  private readonly logger = new Logger(QrCodeGeneratorService.name);
  private readonly defaultSecret: string;
  private readonly defaultBaseUrl: string;

  constructor(private readonly configService?: ConfigService) {
    this.defaultSecret =
      this.configService?.get<string>('QR_SECRET_KEY') ||
      process.env.QR_SECRET_KEY ||
      'phaos_default_cryptographic_secure_salt_2026';
    this.defaultBaseUrl =
      this.configService?.get<string>('QR_VERIFY_BASE_URL') ||
      process.env.QR_VERIFY_BASE_URL ||
      'https://trace.phaos.org/v';
  }

  // ---------------------------------------------------------------------------
  // Génération de la signature cryptographique et de la charge utile
  // ---------------------------------------------------------------------------

  /**
   * Calcule une signature HMAC-SHA256 infalsifiable pour un numéro de série et un horodatage.
   *
   * @param numeroSerie Identifiant univoque du foyer amélioré.
   * @param timestamp   Horodatage Unix en millisecondes.
   * @param secret      Clé secrète de hachage.
   * @returns Empreinte hexadécimale sécurisée de 32 caractères.
   */
  calculerSignature(
    numeroSerie: string,
    timestamp: number,
    secret = this.defaultSecret,
  ): string {
    const raw = `${numeroSerie}:${timestamp}`;
    return crypto
      .createHmac('sha256', secret)
      .update(raw)
      .digest('hex')
      .substring(0, 32);
  }

  /**
   * Construit la charge utile (payload) normalisée à encoder dans le QR Code.
   * Format standard : {baseUrl}/{numeroSerie}?s={signature}&t={timestamp}
   *
   * @param numeroSerie Identifiant univoque du produit.
   * @param options     Options de configuration optionnelles.
   */
  genererPayload(
    numeroSerie: string,
    options?: { timestamp?: number; secret?: string; baseUrl?: string },
  ): { payload: string; signature: string; timestamp: number } {
    const ts = options?.timestamp ?? Date.now();
    const signature = this.calculerSignature(
      numeroSerie,
      ts,
      options?.secret ?? this.defaultSecret,
    );
    const base = (options?.baseUrl ?? this.defaultBaseUrl).replace(/\/+$/, '');
    const payload = `${base}/${encodeURIComponent(numeroSerie)}?s=${signature}&t=${ts}`;

    return { payload, signature, timestamp: ts };
  }

  /**
   * Vérifie l'authenticité et l'intégrité d'une charge utile ou URL scannée.
   *
   * @param payloadScanne Chaîne extraite du QR code.
   * @param secret        Clé secrète de vérification.
   */
  verifierPayload(
    payloadScanne: string,
    secret = this.defaultSecret,
  ): ResultatVerificationPayload {
    try {
      const url = new URL(payloadScanne);
      const segments = url.pathname.split('/').filter(Boolean);
      const numeroSerie = decodeURIComponent(segments[segments.length - 1] || '');
      const signature = url.searchParams.get('s');
      const timestampStr = url.searchParams.get('t');

      if (!numeroSerie || !signature || !timestampStr) {
        return {
          valide: false,
          erreur: 'Format de charge utile incomplet ou invalide',
        };
      }

      const timestamp = parseInt(timestampStr, 10);
      if (isNaN(timestamp)) {
        return { valide: false, erreur: 'Horodatage invalide' };
      }

      const signatureAttendue = this.calculerSignature(
        numeroSerie,
        timestamp,
        secret,
      );

      const signaturesConcordent = crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(signatureAttendue),
      );

      if (!signaturesConcordent) {
        return { valide: false, erreur: 'Signature cryptographique non conforme' };
      }

      return {
        valide: true,
        numero_serie: numeroSerie,
        timestamp,
        signature,
      };
    } catch {
      return { valide: false, erreur: 'URL / Charge utile non parseable' };
    }
  }

  // ---------------------------------------------------------------------------
  // Synthèse matricielle : PNG haute définition et SVG
  // ---------------------------------------------------------------------------

  /**
   * Synthétise l'image matricielle PNG haute résolution à partir du payload.
   * Utilise impérativement le niveau de correction H (High, ~30% de redondance)
   * et une marge optimisée pour les scanners d'appareils mobiles.
   */
  async genererPngBuffer(
    payload: string,
    options?: { largeur?: number; marge?: number },
  ): Promise<Buffer> {
    const width = options?.largeur ?? 1024;
    const margin = options?.marge ?? 2;

    return QRCode.toBuffer(payload, {
      errorCorrectionLevel: 'H',
      type: 'png',
      width,
      margin,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
  }

  /**
   * Synthétise le rendu vectoriel SVG du QR code.
   */
  async genererSvgString(
    payload: string,
    options?: { largeur?: number; marge?: number },
  ): Promise<string> {
    const width = options?.largeur ?? 512;
    const margin = options?.marge ?? 2;

    return QRCode.toString(payload, {
      errorCorrectionLevel: 'H',
      type: 'svg',
      width,
      margin,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Méthode tout-en-un
  // ---------------------------------------------------------------------------

  /**
   * Génère l'ensemble des éléments pour un équipement unitaire :
   * charge utile signée, buffer binaire PNG (HD 1024px) et rendu vectoriel SVG.
   *
   * @param numeroSerie Numéro de série de l'équipement (ex: PHS-2026-FBA-000042)
   * @param options     Options de personnalisation (taille, marge, base URL)
   */
  async genererQrCodeComplet(
    numeroSerie: string,
    options?: QrOptions,
  ): Promise<ResultatGenerationQr> {
    const { payload, signature, timestamp } = this.genererPayload(
      numeroSerie,
      options,
    );

    const largeurPx = options?.largeur ?? 1024;
    const marge = options?.marge ?? 2;

    const [pngBuffer, svgString] = await Promise.all([
      this.genererPngBuffer(payload, { largeur: largeurPx, marge }),
      this.genererSvgString(payload, { largeur: largeurPx, marge }),
    ]);

    this.logger.debug(
      `QR code généré pour "${numeroSerie}" : PNG (${pngBuffer.length} octets, ${largeurPx}px), ` +
        `SVG (${svgString.length} car.), signature: ${signature.substring(0, 8)}...`,
    );

    return {
      numero_serie: numeroSerie,
      signature,
      payload,
      png_buffer: pngBuffer,
      svg_string: svgString,
      niveau_correction: 'H',
      largeur_px: largeurPx,
      date_generation: new Date(timestamp),
    };
  }
}
