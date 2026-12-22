jest.mock('../src/modules/qr/label-pdf/label-pdf.service', () => ({
  LabelPdfService: class LabelPdfService {},
}));

import { QrService } from '../src/modules/qr/qr.service';
import { QrCodeGeneratorService } from '../src/modules/qr/qr-code-generator.service';
import { StatutConformite } from '../src/modules/products/entities/produit.entity';
import { testCase } from './test-case';

describe('Module qr', () => {
  testCase('qr', 'génère et vérifie une charge QR unique par numéro de série', () => {
    const service = new QrCodeGeneratorService();
    const premier = service.genererPayload('PM01-001', {
      timestamp: 1_800_000_000_000,
      secret: 'test-secret',
    });
    const second = service.genererPayload('PM01-002', {
      timestamp: 1_800_000_000_000,
      secret: 'test-secret',
    });

    expect(premier.payload).not.toBe(second.payload);
    expect(
      service.verifierPayload(premier.payload, 'test-secret'),
    ).toMatchObject({
      valide: true,
      numero_serie: 'PM01-001',
      timestamp: 1_800_000_000_000,
    });
    expect(service.verifierPayload(premier.payload, 'wrong-secret').valide).toBe(false);
  });

  testCase('qr', 'ne liste dans la section QR que les produits conformes ou validés', async () => {
    const queryBuilder = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    const service = new QrService(
      { createQueryBuilder: jest.fn(() => queryBuilder) } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(service.listerPourActivation()).resolves.toEqual([]);

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'produit.statut_conformite IN (:...statutsConformes)',
      {
        statutsConformes: [
          StatutConformite.CONFORME,
          StatutConformite.VALIDE,
        ],
      },
    );
  });
});
