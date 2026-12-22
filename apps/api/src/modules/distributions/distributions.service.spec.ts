import { Readable } from 'stream';

jest.mock('@nestjs/event-emitter', () => ({
  EventEmitter2: class EventEmitter2 {},
}));

import { DistributionsService } from './distributions.service';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import { Produit, StatutStock } from '../products/entities/produit.entity';
import { Entrepot } from '../entrepots/entities/entrepot.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { Projet } from '../projets/entities/projet.entity';
import { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import {
  CanalDistribution,
  Distribution,
  StatutPaiementDistribution,
} from './entities/distribution.entity/distribution.entity';
import { CreateDistributionDto } from './dto/create-distribution.dto';
import type { User } from '../identity/users/entities/user.entity';

describe('DistributionsService - ménages disponibles', () => {
  it('retourne tous les ménages avec les champs utiles au formulaire mobile', async () => {
    const menage = {
      id: 'menage-1',
      anarana_sy_fanampiny_loham_pianakaviana: 'Rabe Jean',
      nom_chef_menage: 'Rabe Jean',
      cin: '123456789012',
      telephone: '0340000000',
      numero_serie: 'MEN-01',
      faritra: 'Analamanga',
      distrika: 'Antananarivo',
      kaominina: 'Ambohidratrimo',
      fokontany: 'Anosiala',
      adresse: 'Lot A1',
      nombre_personnes: 5,
      nombre_adultes: 3,
      nombre_enfants: 2,
      projet_id: null,
      distribution_id: null,
      achat_validee: false,
      projet: null,
      distribution: null,
    };
    const find = jest.fn().mockResolvedValue([menage]);
    const service = Object.create(
      DistributionsService.prototype,
    ) as DistributionsService;
    Object.assign(service, {
      dataSource: {
        getRepository: jest.fn().mockReturnValue({ find }),
      },
    });

    const result = await service.listerMenagesDisponibles();

    expect(find).toHaveBeenCalledWith({
      where: {},
      relations: { projet: true, distribution: true },
      order: { date_creation: 'DESC' },
    });
    expect(result[0]).toMatchObject({
      id: 'menage-1',
      nom_complet: 'Rabe Jean',
      cin: '123456789012',
      telephone: '0340000000',
      region: 'Analamanga',
      localite: 'Anosiala',
      adresse: 'Lot A1',
      nombre_personnes: 5,
      nombre_adultes: 3,
      nombre_enfants: 2,
    });
  });

  describe('DistributionsService - validation transactionnelle du mouvement', () => {
    function creerContexte(stockModifie: number) {
      const produit = {
        id: 'produit-1',
        numero_serie: 'PM-01',
        modele: 'Foyer',
        statut_stock: StatutStock.EN_STOCK,
        unites: 3,
        entrepot_id: 'entrepot-1',
        code_qr_id: 'qr-1',
      };
      const qr = {
        id: 'qr-1',
        produit_id: 'produit-1',
        statut: StatutCodeQr.ACTIVE,
      };
      const produitQuery = {
        where: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(produit),
      };
      const qrQuery = {
        where: jest.fn().mockReturnThis(),
        setLock: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(qr),
      };
      const entrepotQuery = {
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: stockModifie }),
      };
      const projet = {
        id: 'projet-1',
        titre: 'Projet test',
        regions: ['Analamanga'],
        bailleur: null,
        ministere: null,
      };
      const menage = {
        id: 'menage-1',
        nom_chef_menage: 'Rabe Jean',
        cin: '123456789012',
        faritra: 'Analamanga',
        distrika: 'Antananarivo',
        kaominina: 'Ambohidratrimo',
        fokontany: 'Anosiala',
        achat_validee: false,
        projet_id: null,
      };
      const repositories = new Map<unknown, unknown>([
        [
          Produit,
          {
            createQueryBuilder: jest.fn().mockReturnValue(produitQuery),
            findOne: jest.fn().mockResolvedValue({
              ...produit,
              lotProduit: { id_entreprise_ref: null },
            }),
            save: jest.fn().mockImplementation(async (value: object) => value),
          },
        ],
        [
          CodeQR,
          {
            createQueryBuilder: jest.fn().mockReturnValue(qrQuery),
            save: jest.fn().mockImplementation(async (value: object) => value),
          },
        ],
        [Entrepot, { createQueryBuilder: jest.fn().mockReturnValue(entrepotQuery) }],
        [
          Projet,
          {
            findOne: jest.fn().mockResolvedValue(projet),
            save: jest.fn().mockImplementation(async (value: object) => value),
          },
        ],
        [
          Beneficiaire,
          {
            findOne: jest.fn().mockResolvedValue(menage),
            save: jest.fn().mockImplementation(async (value: object) => value),
          },
        ],
      ]);
      const manager = {
        getRepository: jest.fn((entity: unknown) => repositories.get(entity)),
        create: jest.fn((_entity: unknown, value: object) => value),
        save: jest.fn(async (entity: unknown, value: object) =>
          entity === Distribution ? { ...value, id: 'distribution-1' } : value,
        ),
      };
      const service = Object.create(
        DistributionsService.prototype,
      ) as DistributionsService;
      Object.assign(service, {
        logger: { warn: jest.fn(), error: jest.fn() },
        dataSource: {
          transaction: jest.fn(
            (callback: (transactionManager: typeof manager) => Promise<unknown>) =>
              callback(manager),
          ),
        },
        eventEmitter: { emit: jest.fn() },
        persisterFichier: jest.fn().mockResolvedValue({
          nom: 'preuve.jpg',
          chemin: 'preuve-test-inexistante.jpg',
          url: '/uploads/preuves/preuve.jpg',
          typeMime: 'image/jpeg',
        }),
      });

      return { service, produit, qr, entrepotQuery };
    }

    const dto: CreateDistributionDto = {
      produit_id: 'produit-1',
      canal: CanalDistribution.GRATUIT,
      projet_id: 'projet-1',
      menage_id: 'menage-1',
      latitude: -18.9,
      longitude: 47.5,
      date_capture_appareil: '2026-12-04T12:00:00.000Z',
      statut_paiement: StatutPaiementDistribution.NON_APPLICABLE,
      prix: 0,
    };
    const fichiers: Express.Multer.File[] = [
      {
        fieldname: 'photos',
        originalname: 'preuve.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 4,
        stream: Readable.from([]),
        destination: '',
        filename: '',
        path: '',
        buffer: Buffer.from('photo'),
      },
    ];
    const utilisateur = {
      id: 'agent-1',
      role: 'SUPERADMIN',
      firstName: 'Agent',
      lastName: 'Terrain',
    } as User;

    it('distribue le produit et décrémente le nombre d’unités dans la même transaction', async () => {
      const { service, produit, qr, entrepotQuery } = creerContexte(1);

      await service.creer(dto, fichiers, utilisateur);

      expect(produit.statut_stock).toBe(StatutStock.DISTRIBUE);
      expect(qr.statut).toBe(StatutCodeQr.DISTRIBUE);
      expect(entrepotQuery.set).toHaveBeenCalledWith({
        stock_disponible: expect.any(Function),
      });
      expect(entrepotQuery.set.mock.calls[0][0].stock_disponible()).toBe(
        'stock_disponible - :unitesDistribuees',
      );
      expect(entrepotQuery.where).toHaveBeenCalledWith(
        'id = :id AND stock_disponible >= :unitesDistribuees',
        { id: 'entrepot-1', unitesDistribuees: 3 },
      );
    });

    it('refuse la distribution si le compteur de l’entrepôt ne couvre pas les unités', async () => {
      const { service, entrepotQuery } = creerContexte(0);

      await expect(service.creer(dto, fichiers, utilisateur)).rejects.toThrow(
        'Le stock disponible de l’entrepôt est insuffisant',
      );
      expect(entrepotQuery.execute).toHaveBeenCalledTimes(1);
    });
  });

  describe('DistributionsService - foyers disponibles', () => {
    it('ne propose que les produits en stock avec un QR actif', async () => {
      const produit = {
        id: 'produit-1',
        numero_serie: 'PM07',
        modele: 'Foyer amélioré',
        codeQr: { id: 'qr-1', code: 'QR-PM07' },
      };
      const queryBuilder = {
        leftJoinAndMapOne: jest.fn(),
        where: jest.fn(),
        andWhere: jest.fn(),
        orderBy: jest.fn(),
        getMany: jest.fn().mockResolvedValue([produit]),
      };
      queryBuilder.leftJoinAndMapOne.mockReturnValue(queryBuilder);
      queryBuilder.where.mockReturnValue(queryBuilder);
      queryBuilder.andWhere.mockReturnValue(queryBuilder);
      queryBuilder.orderBy.mockReturnValue(queryBuilder);

      const service = Object.create(
        DistributionsService.prototype,
      ) as DistributionsService;
      Object.assign(service, {
        dataSource: {
          getRepository: jest.fn().mockReturnValue({
            createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
          }),
        },
      });

      const result = await service.listerProduitsDisponibles();

      expect(queryBuilder.leftJoinAndMapOne).toHaveBeenCalledWith(
        'produit.codeQr',
        CodeQR,
        'codeQr',
        'codeQr.produit_id = produit.id',
      );
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'produit.statut_stock = :statutStock',
        { statutStock: 'en_stock' },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'produit.unites > 0',
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'codeQr.statut = :statutQr',
        { statutQr: 'active' },
      );
      expect(result).toEqual([
        {
          id: 'produit-1',
          numero_serie: 'PM07',
          modele: 'Foyer amélioré',
          codeQr: { id: 'qr-1', code: 'QR-PM07' },
        },
      ]);
    });
  });
});
