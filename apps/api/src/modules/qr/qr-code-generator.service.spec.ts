import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { QrCodeGeneratorService } from './qr-code-generator.service';

/**
 * Fonction utilitaire pour décoder une image QR code PNG depuis son buffer binaire.
 */
function decodeQrPng(buffer: Buffer): { data: string; width: number; height: number } | null {
  const png = PNG.sync.read(buffer);
  const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  if (!code) return null;
  return { data: code.data, width: png.width, height: png.height };
}

describe('QrCodeGeneratorService (Tâche 3.1)', () => {
  let service: QrCodeGeneratorService;

  beforeAll(() => {
    jest.setTimeout(30000);
  });

  beforeEach(() => {
    const mockConfigService = {
      get: (key: string) => {
        if (key === 'QR_SECRET_KEY') return 'test_super_secret_phaos_key_2026';
        if (key === 'QR_VERIFY_BASE_URL') return 'https://trace.phaos.org/v';
        return null;
      },
    };

    service = new QrCodeGeneratorService(mockConfigService as any);
  });

  it('devrait être défini', () => {
    expect(service).toBeDefined();
  });

  // ---------------------------------------------------------------------------
  // 1. Unicité et format de la charge utile
  // ---------------------------------------------------------------------------
  describe('Unicité et formatage de la charge utile', () => {
    it('devrait générer un payload unique pour chaque numéro de série', () => {
      const sn1 = 'PHS-2026-FBA-000001';
      const sn2 = 'PHS-2026-FBA-000002';

      const p1 = service.genererPayload(sn1);
      const p2 = service.genererPayload(sn2);

      expect(p1.payload).not.toBe(p2.payload);
      expect(p1.signature).not.toBe(p2.signature);
      expect(p1.payload).toContain(encodeURIComponent(sn1));
      expect(p2.payload).toContain(encodeURIComponent(sn2));
      expect(p1.payload).toMatch(/^https:\/\/trace\.phaos\.org\/v\/PHS-2026-FBA-000001\?s=[a-f0-9]{32}&t=\d+$/);
    });

    it('devrait produire une signature différente si le timestamp diffère', () => {
      const sn = 'PHS-2026-FBA-000042';
      const sig1 = service.calculerSignature(sn, 1000000);
      const sig2 = service.calculerSignature(sn, 2000000);

      expect(sig1).not.toBe(sig2);
      expect(sig1.length).toBe(32);
      expect(sig2.length).toBe(32);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Intégrité et détection de falsification de la signature
  // ---------------------------------------------------------------------------
  describe('Intégrité de la signature cryptographique', () => {
    it('devrait valider avec succès un payload légitime', () => {
      const sn = 'PHS-2026-FBA-000099';
      const { payload, signature, timestamp } = service.genererPayload(sn);

      const verification = service.verifierPayload(payload);

      expect(verification.valide).toBe(true);
      expect(verification.numero_serie).toBe(sn);
      expect(verification.signature).toBe(signature);
      expect(verification.timestamp).toBe(timestamp);
      expect(verification.erreur).toBeUndefined();
    });

    it('devrait rejeter un payload dont le numéro de série a été altéré', () => {
      const sn = 'PHS-2026-FBA-000099';
      const { payload } = service.genererPayload(sn);

      // Falsification : remplacement du numéro de série dans l'URL
      const payloadFalsifie = payload.replace('PHS-2026-FBA-000099', 'PHS-2026-FBA-000001');

      const verification = service.verifierPayload(payloadFalsifie);

      expect(verification.valide).toBe(false);
      expect(verification.erreur).toContain('Signature cryptographique non conforme');
    });

    it('devrait rejeter un payload dont la signature a été modifiée', () => {
      const sn = 'PHS-2026-FBA-000099';
      const { payload } = service.genererPayload(sn);

      // Falsification : altération du dernier caractère de la signature
      const payloadFalsifie = payload.slice(0, -5) + 'abcde';

      const verification = service.verifierPayload(payloadFalsifie);

      expect(verification.valide).toBe(false);
      expect(verification.erreur).toContain('Signature cryptographique non conforme');
    });

    it('devrait rejeter une URL malformée ou incomplète', () => {
      expect(service.verifierPayload('not-a-valid-url').valide).toBe(false);
      expect(service.verifierPayload('https://trace.phaos.org/v/').valide).toBe(false);
      expect(service.verifierPayload('https://trace.phaos.org/v/PHS-123').valide).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Synthèse matricielle et décodage de l'image (PNG et SVG)
  // ---------------------------------------------------------------------------
  describe('Synthèse matricielle et décodage réel', () => {
    it('devrait générer un flux PNG HD et un SVG conformes avec niveau de correction H', async () => {
      const sn = 'PHS-2026-FBA-000123';
      const resultat = await service.genererQrCodeComplet(sn, { largeur: 256 });

      expect(resultat.numero_serie).toBe(sn);
      expect(resultat.niveau_correction).toBe('H');
      expect(resultat.largeur_px).toBe(256);

      // Vérification Buffer PNG
      expect(Buffer.isBuffer(resultat.png_buffer)).toBe(true);
      expect(resultat.png_buffer.length).toBeGreaterThan(500);
      // Signature binaire PNG standard : 0x89 0x50 0x4E 0x47
      expect(resultat.png_buffer[0]).toBe(0x89);
      expect(resultat.png_buffer[1]).toBe(0x50);
      expect(resultat.png_buffer[2]).toBe(0x4e);
      expect(resultat.png_buffer[3]).toBe(0x47);

      // Vérification Rendu vectoriel SVG
      expect(resultat.svg_string).toContain('<svg');
      expect(resultat.svg_string).toContain('</svg>');
      expect(resultat.svg_string).toContain('viewBox=');
    }, 30000);

    it("devrait décoder avec succès l'image PNG générée et retrouver le payload exact", async () => {
      const sn = 'PHS-2026-FBA-000777';
      const resultat = await service.genererQrCodeComplet(sn, { largeur: 256, marge: 2 });

      // Décodage réel des pixels de l'image via jsQR
      const decoded = decodeQrPng(resultat.png_buffer);

      expect(decoded).not.toBeNull();
      expect(decoded?.data).toBe(resultat.payload);
      expect(decoded?.width).toBe(256);
      expect(decoded?.height).toBe(256);

      // Vérification que le payload extrait des pixels est valide et authentique
      const verification = service.verifierPayload(decoded!.data);
      expect(verification.valide).toBe(true);
      expect(verification.numero_serie).toBe(sn);
    }, 30000);

    it('devrait résister à une dégradation / obstruction partielle grâce au niveau de correction H', async () => {
      const sn = 'PHS-2026-FBA-000888';
      const resultat = await service.genererQrCodeComplet(sn, { largeur: 256, marge: 2 });

      // Charger les pixels du PNG
      const png = PNG.sync.read(resultat.png_buffer);

      // Simuler une tache / dégradation physique : noircir un carré de 25x25 pixels
      // au centre du QR code (environ 20% de la zone utile)
      const startX = 115;
      const startY = 115;
      const patchSize = 25;

      for (let y = startY; y < startY + patchSize; y++) {
        for (let x = startX; x < startX + patchSize; x++) {
          const idx = (png.width * y + x) << 2;
          png.data[idx] = 0;     // R
          png.data[idx + 1] = 0; // G
          png.data[idx + 2] = 0; // B
          png.data[idx + 3] = 255; // Alpha
        }
      }

      // Le décodage doit réussir malgré l'obstruction grâce au niveau de redondance H (~30%)
      const codeObstrue = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);

      expect(codeObstrue).not.toBeNull();
      expect(codeObstrue?.data).toBe(resultat.payload);

      const verification = service.verifierPayload(codeObstrue!.data);
      expect(verification.valide).toBe(true);
      expect(verification.numero_serie).toBe(sn);
    }, 30000);
  });
});
