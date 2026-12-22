jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { ForbiddenException } from '@nestjs/common';
import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import { User } from '../identity/users/entities/user.entity';
import { StockService } from './stock.service';

describe('StockService', () => {
  let service: StockService;
  let queryBuilder: {
    leftJoinAndSelect: jest.Mock;
    orderBy: jest.Mock;
    andWhere: jest.Mock;
    getMany: jest.Mock;
  };
  let produitsRepository: { createQueryBuilder: jest.Mock };
  let organizationsRepository: { find: jest.Mock; findOne: jest.Mock };
  let dolibarrService: { recupererStockProduit: jest.Mock };

  beforeEach(() => {
    queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn(),
    };
    produitsRepository = { createQueryBuilder: jest.fn(() => queryBuilder) };
    organizationsRepository = {
      find: jest.fn().mockResolvedValue([{ id: 'org-1', name: 'Entreprise A' }]),
      findOne: jest.fn().mockResolvedValue({ id: 'org-1', name: 'Entreprise A' }),
    };
    dolibarrService = { recupererStockProduit: jest.fn() };
    service = new StockService(
      produitsRepository as never,
      organizationsRepository as never,
      dolibarrService as unknown as DolibarrService,
    );
  });

  it('uses Dolibarr stock and restricts a company user to their organization', async () => {
    queryBuilder.getMany.mockResolvedValue([
      {
        numero_serie: 'SERIE-1',
        modele: 'Modele A',
        unites: 12,
        id_produit_dolibarr: '42',
        lotProduit: { code_lot: 'LOT-1', id_entreprise_ref: 'org-1' },
      } as Produit,
    ]);
    dolibarrService.recupererStockProduit.mockResolvedValue(7);
    const user = {
      role: { name: 'RESPONSABLE_ENTREPRISE' },
      organizationId: 'org-1',
    } as User;

    const result = await service.obtenirStockEntreprise(user);

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'lotProduit.id_entreprise_ref = :entrepriseId',
      { entrepriseId: 'org-1' },
    );
    expect(result.total_stock).toBe(7);
    expect(result.source).toBe('dolibarr');
    expect(result.lots[0].total_unites).toBe(12);
  });

  it('reports Dolibarr failures and marks the local units as an estimate', async () => {
    queryBuilder.getMany.mockResolvedValue([
      {
        numero_serie: 'SERIE-2',
        modele: 'Modele B',
        unites: 4,
        id_produit_dolibarr: '43',
        lotProduit: { code_lot: 'LOT-2', id_entreprise_ref: 'org-1' },
      } as Produit,
    ]);
    dolibarrService.recupererStockProduit.mockRejectedValue(
      new Error('Dolibarr indisponible'),
    );
    const user = {
      role: { name: 'RESPONSABLE_ENTREPRISE' },
      organizationId: 'org-1',
    } as User;

    const result = await service.obtenirStockEntreprise(user);

    expect(result.total_stock).toBe(4);
    expect(result.source).toBe('local');
    expect(result.erreurs_dolibarr).toEqual([
      'Stock Dolibarr indisponible pour le produit SERIE-2; estimation locale utilisée.',
    ]);
  });

  it('excludes a distributed product from the web stock totals', async () => {
    queryBuilder.getMany.mockResolvedValue([
      {
        numero_serie: 'SERIE-3',
        modele: 'Modele C',
        unites: 1,
        id_produit_dolibarr: '44',
        statut_stock: StatutStock.DISTRIBUE,
        lotProduit: { code_lot: 'LOT-3', id_entreprise_ref: 'org-1' },
      } as Produit,
    ]);
    const user = {
      role: { name: 'RESPONSABLE_ENTREPRISE' },
      organizationId: 'org-1',
    } as User;

    const result = await service.obtenirStockEntreprise(user);

    expect(result.total_stock).toBe(0);
    expect(result.lots[0].total_unites).toBe(0);
    expect(dolibarrService.recupererStockProduit).not.toHaveBeenCalled();
  });

  it('refuses to show all companies to a non-superadmin without an organization', async () => {
    const user = { role: { name: 'RESPONSABLE_PRODUIT' } } as User;

    await expect(service.obtenirStockEntreprise(user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(produitsRepository.createQueryBuilder).not.toHaveBeenCalled();
  });
});
