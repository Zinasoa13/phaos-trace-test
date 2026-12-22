import { StockService } from '../src/modules/stock/stock.service';
import { StatutStock } from '../src/modules/products/entities/produit.entity';
import { testCase } from './test-case';

describe('Module stock', () => {
  testCase('stock', 'calcule le stock local par lot en excluant les produits distribués', async () => {
    const produits = [
      {
        numero_serie: 'PM01-001',
        reference_lot: 'LOT-PM-01',
        modele: 'Petit Modèle',
        unites: 2,
        statut_stock: StatutStock.EN_STOCK,
        lotProduit: { id_entreprise_ref: 'org-1', code_lot: 'LOT-PM-01' },
      },
      {
        numero_serie: 'PM01-002',
        reference_lot: 'LOT-PM-01',
        modele: 'Petit Modèle',
        unites: 1,
        statut_stock: StatutStock.DISTRIBUE,
        lotProduit: { id_entreprise_ref: 'org-1', code_lot: 'LOT-PM-01' },
      },
    ];
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(produits),
    };
    const service = new StockService(
      { createQueryBuilder: jest.fn(() => queryBuilder) } as never,
      { find: jest.fn().mockResolvedValue([{ id: 'org-1', name: 'Entreprise A' }]) } as never,
    );

    const resultat = await service.obtenirStockEntreprise({
      role: 'RESPONSABLE_ENTREPRISE',
      organizationId: 'org-1',
    } as never);

    expect(resultat.total_stock).toBe(2);
    expect(resultat.total_produits).toBe(2);
    expect(resultat.lots[0]).toMatchObject({
      numero_lot: 'LOT-PM-01',
      entreprise_nom: 'Entreprise A',
      nombre_produits: 2,
      total_unites: 2,
      source_stock: 'local',
    });
  });
});
