jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
}));

import { Brackets } from 'typeorm';
import { ProductsService } from './products.service';
import { verifierAccesProduit } from './product-access';
import type { User } from '../identity/users/entities/user.entity';
import { LotImport } from '../imports/entities/lot-import.entity';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import { LotProduit } from './entities/lot-produit.entity';
import {
  Produit,
  StatutConformite,
  StatutStock,
} from './entities/produit.entity';
import { ENTREPOT_DEFAUT_ID } from '../entrepots/entities/entrepot.entity';

describe('ProductsService - validation QR en masse', () => {
  const creerService = () => {
    const service = Object.create(ProductsService.prototype) as ProductsService;
    const transaction = jest.fn().mockResolvedValue([]);
    const qrCodeGeneratorService = {
      verifierPayload: jest.fn((payload: string) => ({
        valide: true,
        numero_serie: payload === 'payload-1' ? 'SERIE-1' : 'SERIE-2',
      })),
    };

    Object.assign(service, {
      dataSource: { transaction },
      qrCodeGeneratorService,
    });

    return { service, transaction };
  };

  const creerProduit = (overrides: Record<string, string>) => ({
    numero_serie: 'SERIE-1',
    numero_lot: 'LOT-1',
    modele: 'Modèle test',
    payload_qr: 'payload-1',
    code_qr: 'QR-1',
    ...overrides,
  });

  it('rejette les codes QR répétés avant toute persistance', async () => {
    const { service, transaction } = creerService();

    await expect(
      service.validerEtSynchroniserProduits([
        creerProduit({}),
        creerProduit({
          numero_serie: 'SERIE-2',
          payload_qr: 'payload-2',
        }),
      ]),
    ).rejects.toThrow(
      'Chaque produit doit avoir un code QR et un payload distincts',
    );

    expect(transaction).not.toHaveBeenCalled();
  });

  it('accepte la validation en masse de produits appartenant à plusieurs lots', async () => {
    const { service, transaction } = creerService();

    const result = await service.validerEtSynchroniserProduits([
      creerProduit({}),
      creerProduit({
        numero_serie: 'SERIE-2',
        numero_lot: 'LOT-2',
        payload_qr: 'payload-2',
        code_qr: 'QR-2',
      }),
    ]);

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(result.total).toBe(0);
  });

  it('laisse les produits en attente jusqu’à l’activation en masse des QR', async () => {
    const produitFinal = {
      id: 'produit-1',
      numero_serie: 'SERIE-1',
      modele: 'Modèle test',
      unites: 1,
      reference_lot: 'LOT-1',
      statut_conformite: StatutConformite.CONFORME,
      statut_stock: StatutStock.EN_ATTENTE,
      codeQr: {
        id: 'qr-1',
        code: 'QR-1',
        statut: StatutCodeQr.NON_ATTRIBUE,
        url_image: '/qr/QR-1.png',
      },
      lotProduit: { code_lot: 'LOT-1' },
    };
    const lotImportRepository = {
      create: jest.fn((value: object) => value),
      save: jest.fn().mockResolvedValue({ id: 'lot-import-1' }),
    };
    const lotProduitRepository = {
      create: jest.fn((value: object) => value),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest
        .fn()
        .mockResolvedValue({ id: 'lot-produit-1', code_lot: 'LOT-1' }),
    };
    const produitRepository = {
      create: jest.fn((value: object) => value),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (value: Record<string, unknown>) => ({
        ...value,
        id: 'produit-1',
      })),
    };
    const qrRepository = {
      create: jest.fn((value: object) => value),
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn(async (value: Record<string, unknown>) => ({
        ...value,
        id: 'qr-1',
      })),
    };
    const repositories = new Map<unknown, unknown>([
      [LotImport, lotImportRepository],
      [LotProduit, lotProduitRepository],
      [Produit, produitRepository],
      [CodeQR, qrRepository],
    ]);
    const produitRepositoryExterne = {
      update: jest.fn(),
      findOne: jest.fn().mockResolvedValue(produitFinal),
    };
    const service = Object.create(ProductsService.prototype) as ProductsService;
    const qrCodeGeneratorService = {
      verifierPayload: jest.fn(() => ({
        valide: true,
        numero_serie: 'SERIE-1',
      })),
      genererPngBuffer: jest.fn().mockResolvedValue(Buffer.from('png')),
    };
    const dataSource = {
      transaction: jest.fn((callback: (manager: unknown) => Promise<unknown>) =>
        callback({
          getRepository: (entity: unknown) => repositories.get(entity),
        }),
      ),
    };
    Object.assign(service, {
      dataSource,
      produitsRepository: produitRepositoryExterne,
      qrCodeGeneratorService,
      qrStorageService: {
        sauvegarderImage: jest.fn().mockResolvedValue('/qr/QR-1.png'),
      },
    });

    const resultat = await service.validerEtSynchroniserProduits([
      creerProduit({}),
    ]);

    expect(resultat.total).toBe(1);
    expect(qrRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        statut: StatutCodeQr.NON_ATTRIBUE,
        produit_id: 'produit-1',
      }),
    );
    expect(produitRepository.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        code_qr_id: 'qr-1',
      entrepot_id: ENTREPOT_DEFAUT_ID,
        statut_conformite: StatutConformite.CONFORME,
        statut_stock: StatutStock.EN_ATTENTE,
      }),
    );
  });
});

describe('ProductsService - suppression du lot importé', () => {
  it('conserve les données locales si la suppression dans Dolibarr échoue', async () => {
    const service = Object.create(ProductsService.prototype) as ProductsService;
    const transaction = jest.fn();
    const dolibarrService = {
      supprimerFicheProduit: jest
        .fn()
        .mockRejectedValue(new Error('Dolibarr indisponible')),
    };
    const produitsRepository = {
      find: jest.fn().mockResolvedValue([
        {
          numero_serie: 'SERIE-42',
          id_produit_dolibarr: '42',
        },
      ]),
    };

    Object.assign(service, {
      dataSource: { transaction },
      dolibarrService,
      produitsRepository,
    });

    await expect(
      service.supprimerProduitsImportes('lot-import-1'),
    ).rejects.toThrow('Les données PHAOS sont conservées');

    expect(dolibarrService.supprimerFicheProduit).toHaveBeenCalledWith('42');
    expect(transaction).not.toHaveBeenCalled();
  });
});

describe('ProductsService - recherche', () => {
  const creerRecherche = () => {
    let whereCondition: Brackets | undefined;
    const queryBuilder = {
      leftJoinAndSelect: jest.fn(),
      where: jest.fn(),
      orderBy: jest.fn(),
      take: jest.fn(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    queryBuilder.leftJoinAndSelect.mockReturnValue(queryBuilder);
    queryBuilder.where.mockImplementation((condition: Brackets) => {
      whereCondition = condition;
      return queryBuilder;
    });
    queryBuilder.orderBy.mockReturnValue(queryBuilder);
    queryBuilder.take.mockReturnValue(queryBuilder);

    const service = Object.create(ProductsService.prototype) as ProductsService;
    Object.assign(service, {
      produitsRepository: {
        createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      },
    });

    return {
      service,
      getWhereCondition: () => whereCondition,
    };
  };

  const user = { role: { name: 'SUPERADMIN' } } as User;

  async function getSearchConditions(query: string, serialOnly = false) {
    const { service, getWhereCondition } = creerRecherche();
    await expect(service.rechercher(query, user, serialOnly)).rejects.toThrow(
      'Produit non trouvé',
    );

    const conditions = {
      where: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
    };
    const whereCondition = getWhereCondition();
    if (!whereCondition) throw new Error('Conditions de recherche absentes');
    whereCondition.whereFactory(conditions as never);

    return conditions;
  }

  it('ne compare pas un numéro de série au UUID de codeQr', async () => {
    const conditions = await getSearchConditions('PM07');

    expect(conditions.orWhere).not.toHaveBeenCalledWith(
      'codeQr.id = :id',
      expect.anything(),
    );
  });

  it('compare codeQr.id uniquement lorsque la valeur est un UUID', async () => {
    const conditions = await getSearchConditions(
      '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    );

    expect(conditions.orWhere).toHaveBeenCalledWith('codeQr.id = :id', {
      id: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    });
  });

  it('limite le mode Web au numéro de série', async () => {
    const conditions = await getSearchConditions('PM07', true);

    expect(conditions.where).toHaveBeenCalledWith(
      'produit.numero_serie ILIKE :partiel',
      { partiel: '%PM07%' },
    );
    expect(conditions.orWhere).not.toHaveBeenCalled();
  });

  it('permet à un utilisateur sans organisation de rechercher un produit non rattaché', async () => {
    let filtreOrganisation: Brackets | undefined;
    const produit = {
      id: 'produit-1',
      numero_serie: 'SERIE-1',
      modele: 'Foyer test',
      lotProduit: null,
    };
    const queryBuilder = {
      leftJoinAndSelect: jest.fn(),
      where: jest.fn(),
      leftJoin: jest.fn(),
      andWhere: jest.fn((condition: Brackets) => {
        filtreOrganisation = condition;
        return queryBuilder;
      }),
      orderBy: jest.fn(),
      take: jest.fn(),
      getMany: jest.fn().mockResolvedValue([produit]),
    };
    queryBuilder.leftJoinAndSelect.mockReturnValue(queryBuilder);
    queryBuilder.where.mockReturnValue(queryBuilder);
    queryBuilder.leftJoin.mockReturnValue(queryBuilder);
    queryBuilder.orderBy.mockReturnValue(queryBuilder);
    queryBuilder.take.mockReturnValue(queryBuilder);

    const service = Object.create(ProductsService.prototype) as ProductsService;
    Object.assign(service, {
      produitsRepository: {
        createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      },
    });

    const resultat = await service.rechercher(
      'SERIE-1',
      { role: { name: 'AGENT_TERRAIN' } } as User,
      true,
    );

    expect(resultat).toEqual([produit]);
    expect(queryBuilder.leftJoin).toHaveBeenCalledWith(
      'produit.lotProduit',
      'lotProduit',
    );
    const conditions = {
      where: jest.fn().mockReturnThis(),
      orWhere: jest.fn().mockReturnThis(),
    };
    if (!filtreOrganisation) throw new Error('Filtre organisation manquant');
    filtreOrganisation.whereFactory(conditions as never);
    expect(conditions.where).toHaveBeenCalledWith(
      'lotProduit.id_entreprise_ref IS NULL',
    );
    expect(conditions.orWhere).not.toHaveBeenCalled();
  });
});

describe('Accès aux produits non rattachés', () => {
  it('autorise la lecture des produits sans organisation, sans ouvrir l’accès aux autres entreprises', () => {
    const utilisateur = {
      role: 'RESPONSABLE_ENTREPRISE',
      organizationId: 'entreprise-1',
    };

    expect(() =>
      verifierAccesProduit(utilisateur, null, {
        autoriserProduitNonRattache: true,
      }),
    ).not.toThrow();
    expect(() =>
      verifierAccesProduit(utilisateur, 'entreprise-2', {
        autoriserProduitNonRattache: true,
      }),
    ).toThrow('produit rattaché à une autre organisation');
  });
});
