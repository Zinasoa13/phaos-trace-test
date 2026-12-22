jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { BadGatewayException } from '@nestjs/common';
import { OrganizationType } from '../../../common/enums';
import {
  ENTREPOT_DEFAUT_ID,
  Entrepot,
} from '../entities/entrepot.entity';
import { Produit } from '../../products/entities/produit.entity';
import { Organization } from '../../organizations/entities/organization.entity';
import { EntrepotsService } from './entrepots.service';

describe('EntrepotsService', () => {
  const defaultWarehouse = {
    id: ENTREPOT_DEFAUT_ID,
    stock_disponible: 10,
    dolibarr_warehouse_id: '1',
  };
  const organization = {
    id: 'organization-uuid',
    name: 'Entreprise test',
    type: OrganizationType.ENTREPRISE,
    isActive: true,
  };
  const product = {
    id: 'product-uuid',
    numero_serie: 'SERIE-001',
    reference_lot: 'LOT-001',
    id_produit_dolibarr: '8',
    unites: 3,
  };

  function setup() {
    const entrepotRepo = {
      find: jest.fn(),
    };
    const produitRepo = {
      createQueryBuilder: jest.fn(),
    };
    const txEntrepotRepo = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce(defaultWarehouse)
        .mockResolvedValueOnce(null),
      create: jest.fn((value) => value),
      save: jest.fn((value) => Promise.resolve(value)),
      decrement: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const txProduitRepo = {
      createQueryBuilder: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const txOrganizationRepo = {
      find: jest.fn().mockResolvedValue([organization]),
    };
    const dataSource = {
      transaction: jest.fn(async (callback) =>
        callback({
          getRepository: (entity: unknown) => {
            if (entity === Entrepot) return txEntrepotRepo;
            if (entity === Produit) return txProduitRepo;
            if (entity === Organization) return txOrganizationRepo;
            throw new Error('Unmanaged entity');
          },
        }),
      ),
    };
    const dolibarrService = {
      creerEntrepotDolibarr: jest
        .fn()
        .mockResolvedValue({ id: '9', cree: true }),
      enregistrerMouvementEntrepotDolibarr: jest.fn(),
      supprimerEntrepotDolibarr: jest.fn(),
    };
    const produitQuery = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      setLock: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([product]),
    };
    txProduitRepo.createQueryBuilder.mockReturnValue(produitQuery);

    return {
      service: new EntrepotsService(
        entrepotRepo as never,
        produitRepo as never,
        dataSource as never,
        dolibarrService as never,
      ),
      txEntrepotRepo,
      txProduitRepo,
      txOrganizationRepo,
      dataSource,
      dolibarrService,
    };
  }

  it('affecte les produits du lot au nouvel entrepôt et ajuste les stocks Dolibarr', async () => {
    const {
      service,
      txEntrepotRepo,
      txProduitRepo,
      dataSource,
      dolibarrService,
    } = setup();

    const created = await service.creer({
      nom: 'Dépôt Nord',
      entrepriseIds: [organization.id],
      lots: ['LOT-001'],
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(dolibarrService.creerEntrepotDolibarr).toHaveBeenCalledWith(
      expect.objectContaining({ ref: expect.stringMatching(/^WH-/) }),
    );
    expect(dolibarrService.enregistrerMouvementEntrepotDolibarr).toHaveBeenCalledTimes(2);
    expect(dolibarrService.enregistrerMouvementEntrepotDolibarr).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ warehouse_id: 1, qty: -3 }),
    );
    expect(dolibarrService.enregistrerMouvementEntrepotDolibarr).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ warehouse_id: 9, qty: 3 }),
    );
    expect(txEntrepotRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        stock_disponible: 3,
        organizations: [organization],
      }),
    );
    expect(txProduitRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({ entrepot_id: ENTREPOT_DEFAUT_ID }),
      { entrepot_id: created.id },
    );
    expect(txEntrepotRepo.decrement).toHaveBeenCalledWith(
      { id: ENTREPOT_DEFAUT_ID },
      'stock_disponible',
      3,
    );
  });

  it('annule le mouvement distant et supprime le dépôt distant si le second mouvement échoue', async () => {
    const { service, txEntrepotRepo, dolibarrService } = setup();
    dolibarrService.enregistrerMouvementEntrepotDolibarr
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('Dolibarr indisponible'))
      .mockResolvedValueOnce(undefined);

    await expect(
      service.creer({
        nom: 'Dépôt Nord',
        entrepriseIds: [organization.id],
        lots: ['LOT-001'],
      }),
    ).rejects.toBeInstanceOf(BadGatewayException);

    expect(dolibarrService.enregistrerMouvementEntrepotDolibarr).toHaveBeenCalledTimes(3);
    expect(dolibarrService.enregistrerMouvementEntrepotDolibarr).toHaveBeenLastCalledWith(
      expect.objectContaining({ warehouse_id: 1, qty: 3 }),
    );
    expect(dolibarrService.supprimerEntrepotDolibarr).toHaveBeenCalledWith('9');
    expect(txEntrepotRepo.save).not.toHaveBeenCalled();
  });

  it('ajuste le stock d’un entrepôt sans autoriser une quantité négative', () => {
    const entrepot = Object.assign(new Entrepot(), {
      id: 'entrepot-1',
      nom: 'Dépôt test',
      stock_disponible: 4,
    });

    entrepot.ajusterStock(-3);

    expect(entrepot.stock_disponible).toBe(1);
    expect(() => entrepot.ajusterStock(-2)).toThrow(
      'Stock insuffisant dans l\'entrepôt "Dépôt test"',
    );
    expect(entrepot.stock_disponible).toBe(1);
  });
});
