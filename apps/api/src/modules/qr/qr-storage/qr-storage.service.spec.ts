import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { NotFoundException } from '@nestjs/common';
import { QrStorageService } from './qr-storage.service';

describe('QrStorageService (Tâche 3.2)', () => {
  let service: QrStorageService;
  let tempDir: string;

  beforeAll(async () => {
    tempDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'phaos-qr-storage-'),
    );
  });

  afterAll(async () => {
    await fs.promises.rm(tempDir, {
      recursive: true,
      force: true,
    });
  });

  beforeEach(() => {
    service = new QrStorageService({
      get: (key: string) =>
        key === 'app.qrStoragePath'
          ? tempDir
          : key === 'app.url'
            ? 'https://trace.phaos.org'
            : null,
    } as any);
  });

  it('devrait être défini', () => {
    expect(service).toBeDefined();
  });

  describe("Génération de l'url_image", () => {
    it('devrait retourner une url_image pointant vers le fichier PNG du QR code', () => {
      const urlImage = service.genererUrlImage(
        'QR-PHS-2026-FBA-000042',
      );

      expect(urlImage).toBe(
        'https://trace.phaos.org/api/v1/qrcodes/images/QR-PHS-2026-FBA-000042.png',
      );
    });

    it("devrait inclure le chemin de l'url_image dans l'url", () => {
      const urlImage = service.genererUrlImage('QR-TEST-000001');

      expect(urlImage).toContain(
        '/api/v1/qrcodes/images/QR-TEST-000001.png',
      );
    });
  });

  describe('Enregistrement sur le disque local', () => {
    it('devrait enregistrer une image PNG et retourner une url_image valide', async () => {
      const pngBuffer = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        1, 2, 3,
      ]);

      const urlImage = await service.sauvegarderImage(
        pngBuffer,
        'QR-PHS-2026-FBA-000042',
      );

      expect(urlImage).toContain(
        '/api/v1/qrcodes/images/QR-PHS-2026-FBA-000042.png',
      );

      const imageLue = await service.lireImage(
        'QR-PHS-2026-FBA-000042',
      );

      expect(imageLue).toEqual(pngBuffer);
    });

    it("devrait lever une NotFoundException si le fichier n'existe pas", async () => {
      await expect(
        service.lireImage('QR-QR-INEXISTANT-999999'),
      ).rejects.toThrow(NotFoundException);
    });

    it('devrait supprimer une image enregistrée', async () => {
      await service.sauvegarderImage(
        Buffer.from('fake-png'),
        'QR-QR-DEL-000001',
      );

      await service.supprimerImage('QR-QR-DEL-000001');

      await expect(
        service.lireImage('QR-QR-DEL-000001'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});