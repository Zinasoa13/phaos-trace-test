import { DolibarrService } from '../src/modules/dolibarr/dolibarr/dolibarr.service';
import { Produit } from '../src/modules/products/entities/produit.entity';
import { testCase } from './test-case';

describe('Module dolibarr', () => {
  testCase('dolibarr', 'retrouve une fiche produit à partir du numéro de série scanné', async () => {
    const produit = {
      id: 'produit-1',
      numero_serie: 'PM01-001',
      id_produit_dolibarr: '42',
      lotProduit: { id_entreprise_ref: 'org-1' },
    } as Produit;
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(produit),
    };
    const repository = {
      createQueryBuilder: jest.fn(() => queryBuilder),
    };
    const fiche = { id: 42, ref: 'PM01-001', label: 'Petit modèle' };
    const dolibarrApiClient = {
      recupererFicheProduit: jest.fn().mockResolvedValue(fiche),
    };
    const service = new DolibarrService(
      null!,
      null!,
      repository as never,
      dolibarrApiClient as never,
    );

    const resultat = await service.recupererFicheProduitParCodeOuSerie(
      'PM01-001',
      { role: 'SUPERADMIN' } as never,
    );

    expect(dolibarrApiClient.recupererFicheProduit).toHaveBeenCalledWith('42');
    expect(resultat).toMatchObject({
      produit,
      dolibarr: fiche,
      source_donnees: 'dolibarr',
      dolibarr_indisponible: false,
    });
  });
});
