jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import {
  Distribution,
  StatutSynchronisationDolibarr,
} from './entities/distribution.entity/distribution.entity';
import { DistributionDolibarrSyncProcessor } from './distribution-dolibarr-sync.processor';

describe('DistributionDolibarrSyncProcessor', () => {
  const distribution = {
    id: 'distribution-1',
    produit: {
      id_produit_dolibarr: '42',
      numero_serie: 'SERIE-42',
      unites: 1,
    },
    dolibarr_sync_status: StatutSynchronisationDolibarr.EN_ATTENTE,
    dolibarr_sync_error: null,
  } as Distribution;
  const repository = {
    findOne: jest.fn(),
    save: jest.fn(),
  };
  const dolibarrService = {
    enregistrerDistributionProduitDolibarr: jest.fn(),
  };
  let processor: DistributionDolibarrSyncProcessor;

  beforeEach(() => {
    jest.clearAllMocks();
    processor = new DistributionDolibarrSyncProcessor(
      repository as never,
      dolibarrService as unknown as DolibarrService,
    );
    repository.findOne.mockResolvedValue({ ...distribution });
    repository.save.mockImplementation(async (value: Distribution) => value);
  });

  it('marque la distribution synchronisée après le mouvement Dolibarr', async () => {
    dolibarrService.enregistrerDistributionProduitDolibarr.mockResolvedValue(
      undefined,
    );

    await expect(
      processor.synchroniserDistribution('distribution-1'),
    ).resolves.toMatchObject({
      dolibarr_sync_status: StatutSynchronisationDolibarr.SYNCHRONISEE,
      dolibarr_sync_error: null,
    });
    expect(
      dolibarrService.enregistrerDistributionProduitDolibarr,
    ).toHaveBeenCalledWith('distribution-1', distribution.produit, null);
    expect(repository.save).toHaveBeenCalledTimes(1);
  });

  it('conserve la distribution en attente avec le détail d’erreur pour reprise', async () => {
    dolibarrService.enregistrerDistributionProduitDolibarr.mockRejectedValue(
      new Error('DOLIBARR_WAREHOUSE_ID manquant'),
    );

    await expect(
      processor.synchroniserDistribution('distribution-1'),
    ).resolves.toMatchObject({
      dolibarr_sync_status: StatutSynchronisationDolibarr.EN_ATTENTE,
      dolibarr_sync_error: 'DOLIBARR_WAREHOUSE_ID manquant',
    });
    expect(repository.save).toHaveBeenCalledTimes(1);
  });
});
