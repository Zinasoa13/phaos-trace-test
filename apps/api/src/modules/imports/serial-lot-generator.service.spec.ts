jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
}));

import { BadRequestException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { Produit } from '../products/entities/produit.entity';
import { SerialLotGeneratorService } from './serial-lot-generator.service';

describe('SerialLotGeneratorService short identifiers', () => {
  const lotRepository = {} as Repository<LotProduit>;
  const productRepository = {} as Repository<Produit>;
  const dataSource = {
    query: jest.fn(),
  } as unknown as DataSource;
  const service = new SerialLotGeneratorService(
    lotRepository,
    productRepository,
    dataSource,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('initialise de façon idempotente la table des compteurs au démarrage', async () => {
    await service.onModuleInit();

    expect(dataSource.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('CREATE TABLE IF NOT EXISTS produit_modele_compteurs'),
    );
    expect(dataSource.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('ALTER COLUMN code_modele TYPE VARCHAR(32)'),
    );
  });

  it.each([
    ['Petit Modèle', 'PM'],
    ['Moyen Modèle', 'MM'],
    ['Grand Modèle', 'GM'],
    ['Foyer Économique', 'FE'],
  ])('normalise le modèle "%s" en %s', (modele, code) => {
    expect(service.normaliserCodeModele(modele)).toBe(code);
  });

  it('formate les numéros courts de série et de lot', () => {
    expect(service.formaterNumeroSerie('PM', 1)).toBe('PM01');
    expect(service.formaterNumeroSerie('MM', 12)).toBe('MM12');
    expect(service.formaterNumeroSerie('PM', 100)).toBe('PM100');
    expect(service.formaterNumeroLot('PM', 1)).toBe('LOT-PM-01');
  });

  it('réserve atomiquement des séquences indépendantes pour les séries et les lots', async () => {
    (dataSource.query as jest.Mock).mockResolvedValue([
      { compteur_serie: '12', compteur_lot: '4' },
    ]);

    await expect(
      service.reserverIdentifiantsModele('PM', 3, 2),
    ).resolves.toEqual({
      numerosSerie: [10, 11, 12],
      numerosLot: [3, 4],
    });
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('produit_modele_compteurs'),
      ['PM', 3, 2],
    );
  });

  it('refuse un modèle vide', () => {
    expect(() => service.normaliserCodeModele('  ')).toThrow(
      BadRequestException,
    );
  });
});
