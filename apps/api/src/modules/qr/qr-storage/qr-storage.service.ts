import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Service de stockage des images QR (Tâche 3.2).
 *
 * Implémentation : stockage sur disque local sécurisé.
 * Le fichier PNG généré est écrit sur le système de fichiers (répertoire
 * configurable via `QR_STORAGE_PATH`, défaut : `<cwd>/uploads/qrcodes`) puis
 * l'`url_image` publique est générée pour l'affichage et l'impression.
 */
@Injectable()
export class QrStorageService {
  private readonly logger = new Logger(QrStorageService.name);
  private readonly storagePath: string;

  constructor(private readonly configService?: ConfigService) {
    const configuredPath =
      this.configService?.get<string>('app.qrStoragePath') ||
      process.env.QR_STORAGE_PATH ||
      'uploads/qrcodes';

    this.storagePath = path.resolve(process.cwd(), configuredPath);
  }

  /** Chemin absolu du répertoire de stockage des images QR. */
  getStoragePath(): string {
    return this.storagePath;
  }

  /** Construit le chemin physique du fichier image à partir du code QR. */
  getCheminFichier(code: string): string {
    // L'URL publique se termine par `.png` alors que le code stocké n'a pas
    // d'extension : on retire le suffixe pour retrouver le bon fichier.
    const codeSansExtension = code.replace(/\.png$/i, '');
    const codeSanitise = codeSansExtension.replace(/[^A-Za-z0-9-_]/g, '_');
    return path.join(this.storagePath, `${codeSanitise}.png`);
  }

  /**
   * Enregistre le flux binaire PNG sur le disque local et retourne l'`url_image`
   * publique accessible pour l'affichage et l'impression.
   *
   * @param pngBuffer Flux binaire PNG haute résolution (HD).
   * @param code      Identifiant unique du QR code (ex: `QR-PHS-2026-FBA-000042`).
   * @returns         URL absolue de l'image (ex: `https://trace.phaos.org/api/v1/qrcodes/images/QR-XXX.png`).
   */
  async sauvegarderImage(pngBuffer: Buffer, code: string): Promise<string> {
    const filePath = this.getCheminFichier(code);
    await fs.promises.mkdir(this.storagePath, { recursive: true });
    await fs.promises.writeFile(filePath, pngBuffer);

    const urlImage = this.genererUrlImage(code);
    this.logger.log(
      `Image QR enregistrée : "${code}" -> ${filePath} (url: ${urlImage})`,
    );

    return urlImage;
  }

  /** Lit le fichier image depuis le disque local. */
  async lireImage(code: string): Promise<Buffer> {
    const filePath = this.getCheminFichier(code);
    try {
      return await fs.promises.readFile(filePath);
    } catch {
      this.logger.warn(
        `Image QR introuvable : "${code}" (chemin: ${filePath})`,
      );
      throw new NotFoundException(
        `Image QR introuvable pour le code "${code}".`,
      );
    }
  }

  async sauvegarderPreuveActivation(
    photo: Buffer,
    produitId: string,
    numeroSerie: string,
  ): Promise<string> {
    const preuvesDir = path.resolve(process.cwd(), 'uploads', 'qr-activations');
    await fs.promises.mkdir(preuvesDir, { recursive: true });
    const fichier =
      `${produitId}_${numeroSerie}_${Date.now()}`
        .replace(/[^A-Za-z0-9_-]/g, '_') + '.jpg';
    const chemin = path.join(preuvesDir, fichier);
    await fs.promises.writeFile(chemin, photo);
    return `/uploads/qr-activations/${fichier}`;
  }

  async supprimerPreuveActivation(url: string): Promise<void> {
    const nom = path.basename(url);
    const chemin = path.resolve(process.cwd(), 'uploads', 'qr-activations', nom);
    try {
      await fs.promises.unlink(chemin);
    } catch {
      // Idempotent : l'absence du fichier ne doit pas provoquer d'erreur.
    }
  }

  /** Supprime l'image associée (libération des ressources après usage). */
  async supprimerImage(code: string): Promise<void> {
    const filePath = this.getCheminFichier(code);
    try {
      await fs.promises.unlink(filePath);
    } catch {
      // Idempotent : l'absence du fichier ne doit pas lever d'erreur.
    }
  }

  /**
   * Génère l'URL publique de l'image à partir du code QR.
   * Exemple : `https://trace.phaos.org/api/v1/qrcodes/images/QR-PHS-2026-FBA-000042.png`
   */
  genererUrlImage(code: string): string {
    const baseUrl =
      this.configService?.get<string>('app.url') ||
      process.env.APP_URL ||
      process.env.QR_PUBLIC_BASE_URL ||
      'http://localhost:3000';

    const urlBase = baseUrl.replace(/\/+$/, '');
    const codeSanitise = code.replace(/[^A-Za-z0-9-_]/g, '_');

    return `${urlBase}/api/v1/qrcodes/images/${codeSanitise}.png`;
  }
}
