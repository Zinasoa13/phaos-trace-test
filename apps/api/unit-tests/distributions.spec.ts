import { BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import { validate } from 'class-validator';
import { DistributionsService } from '../src/modules/distributions/distributions.service';
import { CreateDistributionDto } from '../src/modules/distributions/dto/create-distribution.dto';
import {
  CanalDistribution,
  Distribution,
} from '../src/modules/distributions/entities/distribution.entity/distribution.entity';
import { Beneficiaire } from '../src/modules/beneficiaires/entities/beneficiaire.entity';
import { Entrepot } from '../src/modules/entrepots/entities/entrepot.entity';
import { PiecePreuve } from '../src/modules/proofs/entities/piece-preuve.entity';
import {
  Produit,
  StatutConformite,
  StatutStock,
} from '../src/modules/products/entities/produit.entity';
import { Projet } from '../src/modules/projets/entities/projet.entity';
import { CodeQR, StatutCodeQr } from '../src/modules/qr/entities/code-qr.entity';
import { testCase } from './test-case';

describe('Module distributions', () => {
  async function soumettreProduitAvecStatuts(
    produitModifications: Record<string, unknown> = {},
    qrModifications: Record<string, unknown> = {},
  ) {
    const produit = {
      id: 'produit-1',
      numero_serie: 'PM01-001',
      code_qr_id: 'qr-1',
      statut_stock: StatutStock.EN_STOCK,
      statut_conformite: StatutConformite.CONFORME,
      unites: 1,
      lotProduit: { id_entreprise_ref: null },
      ...produitModifications,
    };
    const qr = {
      id: 'qr-1',
      produit_id: 'produit-1',
      statut: StatutCodeQr.ACTIVE,
      ...qrModifications,
    };
    const manager = {
      getRepository: jest.fn((entity: Function) => {
        if (entity === Produit) {
          return {
            createQueryBuilder: jest.fn(() => ({
              where: jest.fn().mockReturnThis(),
              setLock: jest.fn().mockReturnThis(),
              getOne: jest.fn().mockResolvedValue(produit),
            })),
            findOne: jest.fn().mockResolvedValue(produit),
            save: jest.fn().mockResolvedValue(produit),
          };
        }
        if (entity === CodeQR) {
          return {
            findOne: jest.fn().mockResolvedValue(qr),
            createQueryBuilder: jest.fn(() => ({
              where: jest.fn().mockReturnThis(),
              setLock: jest.fn().mockReturnThis(),
              getOne: jest.fn().mockResolvedValue(qr),
            })),
            save: jest.fn().mockResolvedValue(qr),
          };
        }
        if (entity === Projet) {
          return {
            findOne: jest.fn().mockResolvedValue({
              id: 'projet-1',
              titre: 'Projet pilote',
              regions: ['Analamanga'],
            }),
            save: jest.fn().mockResolvedValue({}),
          };
        }
        if (entity === Beneficiaire) {
          return {
            findOne: jest.fn().mockResolvedValue({
              id: 'menage-1',
              nom_chef_menage: 'Rabe Jean',
              projet_id: null,
            }),
            save: jest.fn().mockResolvedValue({}),
          };
        }
        return {};
      }),
      create: jest.fn((_entity: Function, value: Record<string, unknown>) => ({ ...value })),
      save: jest.fn(async (entity: Function, value: Record<string, unknown>) =>
        entity === Distribution ? { ...value, id: 'distribution-1' } : value,
      ),
    };
    const service = new DistributionsService(
      {
        transaction: jest.fn((callback: (tx: typeof manager) => unknown) =>
          callback(manager),
        ),
      } as unknown as DataSource,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );
    Reflect.set(
      service,
      'persisterFichier',
      jest.fn().mockResolvedValue({
        nom: 'preuve.png',
        chemin: 'mock://preuve.png',
        url: '/uploads/preuves/preuve.png',
        typeMime: 'image/png',
      }),
    );

    return service.creer(
      {
        produit_id: 'produit-1',
        projet_id: 'projet-1',
        menage_id: 'menage-1',
        canal: CanalDistribution.GRATUIT,
        latitude: -18.9,
        longitude: 47.5,
        date_capture_appareil: new Date().toISOString(),
      } as never,
      [{ buffer: Buffer.from('preuve'), mimetype: 'image/png' } as never],
      { id: 'agent-1', role: 'SUPERADMIN' } as never,
    );
  }

  testCase('distributions', 'exige une preuve valide avant toute écriture', async () => {
    const dataSource = { transaction: jest.fn() } as unknown as DataSource;
    const service = new DistributionsService(
      dataSource,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );

    await expect(
      service.creer(
        {
          produit_id: 'produit-1',
          projet_id: 'projet-1',
          canal: CanalDistribution.GRATUIT,
          date_capture_appareil: '2026-04-12T10:00:00.000Z',
          latitude: -18.9,
          longitude: 47.5,
        } as never,
        [],
        { id: 'agent-1', role: 'SUPERADMIN' } as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  testCase('distributions', 'retourne les mouvements avec produit et preuves associés', async () => {
    const mouvement = {
      id: 'distribution-1',
      produit: { numero_serie: 'PM01-001' },
      piecesPreuve: [{ url_fichier: '/preuves/livraison.jpg' }],
    };
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([mouvement]),
    };
    const dataSource = {
      getRepository: jest.fn(() => ({
        createQueryBuilder: jest.fn(() => queryBuilder),
      })),
    } as unknown as DataSource;
    const service = new DistributionsService(
      dataSource,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );

    const mouvements = await service.lister({
      canal: CanalDistribution.GRATUIT,
      region: 'Analamanga',
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledTimes(2);
    expect(mouvements).toEqual([mouvement]);
  });

  testCase('distributions', 'enregistre le mouvement, la preuve GPS et le rattachement au ménage', async () => {
    const produit = {
      id: 'produit-1',
      numero_serie: 'PM01-001',
      code_qr_id: 'qr-1',
      statut_stock: StatutStock.EN_STOCK,
      statut_conformite: StatutConformite.CONFORME,
      unites: 3,
      entrepot_id: 'ent-1',
      lotProduit: { id_entreprise_ref: 'org-1' },
    };
    const qr = { id: 'qr-1', produit_id: 'produit-1', statut: StatutCodeQr.ACTIVE };
    const projet = {
      id: 'projet-1',
      titre: 'Projet pilote',
      regions: ['Analamanga'],
      bailleur: { name: 'Bailleur A' },
    };
    const menage = {
      id: 'menage-1',
      projet_id: 'projet-1',
      anarana_sy_fanampiny_loham_pianakaviana: 'Razanakoto Jean',
      faritra: 'Analamanga',
      distrika: 'Antananarivo',
      kaominina: 'Antananarivo',
      fokontany: 'Isoraka',
      statut_achat: 'non_validee',
      achat_validee: false,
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
    const executeStock = jest.fn().mockResolvedValue({ affected: 1 });
    const entrepotQuery = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: executeStock,
    };
    const produitRepository = {
      findOne: jest.fn().mockResolvedValue(produit),
      createQueryBuilder: jest.fn(() => produitQuery),
      save: jest.fn().mockResolvedValue(produit),
    };
    const qrRepository = {
      createQueryBuilder: jest.fn(() => qrQuery),
      save: jest.fn().mockResolvedValue(qr),
    };
    const projetRepository = {
      findOne: jest.fn().mockResolvedValue(projet),
      save: jest.fn().mockResolvedValue(projet),
    };
    const menageRepository = {
      findOne: jest.fn().mockResolvedValue(menage),
      save: jest.fn().mockResolvedValue(menage),
    };
    const entrepotRepository = {
      createQueryBuilder: jest.fn(() => entrepotQuery),
    };
    const repositories = new Map<Function, unknown>([
      [Produit, produitRepository],
      [CodeQR, qrRepository],
      [Projet, projetRepository],
      [Beneficiaire, menageRepository],
      [Entrepot, entrepotRepository],
    ]);
    const manager = {
      getRepository: jest.fn((entity: Function) => repositories.get(entity)),
      create: jest.fn((_entity: Function, value: Record<string, unknown>) => ({ ...value })),
      save: jest.fn(async (entity: Function, value: Record<string, unknown>) =>
        entity === Distribution ? { ...value, id: 'distribution-1' } : value,
      ),
    };
    const dataSource = {
      transaction: jest.fn(
        async (operation: (transactionManager: typeof manager) => unknown) =>
          operation(manager),
      ),
    } as unknown as DataSource;
    const eventEmitter = { emit: jest.fn() };
    const service = new DistributionsService(
      dataSource,
      eventEmitter as unknown as EventEmitter2,
    );
    Reflect.set(
      service,
      'persisterFichier',
      jest.fn().mockResolvedValue({
        nom: 'preuve.png',
        chemin: 'mock://preuve.png',
        url: '/uploads/preuves/preuve.png',
        typeMime: 'image/png',
      }),
    );

    const resultat = await service.creer(
      {
        numero_serie: 'PM01-001',
        projet_id: 'projet-1',
        menage_id: 'menage-1',
        canal: CanalDistribution.GRATUIT,
        latitude: -18.9,
        longitude: 47.5,
        date_capture_appareil: new Date().toISOString(),
      } as never,
      [{ buffer: Buffer.from('preuve'), mimetype: 'image/png' } as never],
      {
        id: 'agent-1',
        role: 'SUPERADMIN',
        firstName: 'Agent',
        lastName: 'Terrain',
      } as never,
    );

    expect(resultat).toMatchObject({
      id: 'distribution-1',
      produit_id: 'produit-1',
      menage_id: 'menage-1',
      latitude: -18.9,
      longitude: 47.5,
      piecesPreuve: [{ url_fichier: '/uploads/preuves/preuve.png' }],
    });
    expect(produit.statut_stock).toBe(StatutStock.DISTRIBUE);
    expect(qr.statut).toBe(StatutCodeQr.DISTRIBUE);
    expect(menage).toMatchObject({
      achat_validee: true,
      produit_id: 'produit-1',
      distribution_id: 'distribution-1',
      projet_id: 'projet-1',
    });
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'distribution.confirmed',
      expect.objectContaining({
        distribution_id: 'distribution-1',
        produit_id: 'produit-1',
        acteur_id: 'agent-1',
      }),
    );
    expect(entrepotQuery.where).toHaveBeenCalledWith(
      'id = :id AND stock_disponible >= :unitesDistribuees',
      { id: 'ent-1', unitesDistribuees: 3 },
    );
    expect(executeStock).toHaveBeenCalledTimes(1);
  });

  testCase('distributions', 'ne propose que les produits conformes en stock avec un QR actif', async () => {
    const produits = [{
      id: 'produit-1',
      numero_serie: 'PM01-001',
      modele: 'Foyer conforme',
      codeQr: { id: 'qr-1', code: 'QR-PM01-001' },
    }];
    const queryBuilder = {
      leftJoinAndMapOne: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(produits),
    };
    const service = new DistributionsService(
      {
        getRepository: jest.fn(() => ({
          createQueryBuilder: jest.fn(() => queryBuilder),
        })),
      } as unknown as DataSource,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );

    await expect(service.listerProduitsDisponibles()).resolves.toMatchObject([
      { id: 'produit-1', numero_serie: 'PM01-001', codeQr: { id: 'qr-1' } },
    ]);
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'produit.statut_stock = :statutStock',
      { statutStock: StatutStock.EN_STOCK },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'produit.statut_conformite IN (:...statutsConformes)',
      { statutsConformes: [StatutConformite.CONFORME, StatutConformite.VALIDE] },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('produit.unites > 0');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'codeQr.statut = :statutQr',
      { statutQr: StatutCodeQr.ACTIVE },
    );
  });

  testCase('distributions', 'charge les ménages et leurs informations d’affichage', async () => {
    const menage = {
      id: 'menage-1',
      nom_chef_menage: 'Rabe Jean',
      anarana_sy_fanampiny_loham_pianakaviana: 'Rabe Jean',
      cin: '123456789012',
      telephone: '0340000000',
      faritra: 'Analamanga',
      distrika: 'Antananarivo',
      kaominina: 'Ambohidratrimo',
      fokontany: 'Anosiala',
      projet_id: 'projet-1',
      achat_validee: false,
      projet: { id: 'projet-1', titre: 'Projet pilote' },
      distribution: null,
    };
    const find = jest.fn().mockResolvedValue([menage]);
    const service = new DistributionsService(
      {
        getRepository: jest.fn(() => ({ find })),
      } as unknown as DataSource,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );

    await expect(
      service.listerMenagesDisponibles('projet-1'),
    ).resolves.toMatchObject([
      {
        id: 'menage-1',
        nom_complet: 'Rabe Jean',
        cin: '123456789012',
        telephone: '0340000000',
        region: 'Analamanga',
        district: 'Antananarivo',
        commune: 'Ambohidratrimo',
        localite: 'Anosiala',
        projet: { id: 'projet-1', titre: 'Projet pilote' },
      },
    ]);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { projet_id: 'projet-1' } }),
    );
  });

  testCase('distributions', 'refuse un produit dont la conformité n’est pas validée', async () => {
    await expect(
      soumettreProduitAvecStatuts({
        statut_conformite: StatutConformite.NON_CONFORME,
      }),
    ).rejects.toThrow('sa conformité doit être validée');
  });

  testCase('distributions', 'refuse un produit qui n’est plus en stock', async () => {
    await expect(
      soumettreProduitAvecStatuts({ statut_stock: StatutStock.EN_ATTENTE }),
    ).rejects.toThrow('il doit être en stock');
  });

  testCase('distributions', 'refuse un produit dont le QR code n’est pas actif', async () => {
    await expect(
      soumettreProduitAvecStatuts({}, { statut: StatutCodeQr.NON_ATTRIBUE }),
    ).rejects.toThrow('QR code du produit doit être actif');
  });

  testCase('distributions', 'refuse un produit déjà distribué', async () => {
    await expect(
      soumettreProduitAvecStatuts(
        { statut_stock: StatutStock.DISTRIBUE },
        { statut: StatutCodeQr.DISTRIBUE },
      ),
    ).rejects.toThrow('a déjà été distribué');
  });

  testCase('distributions', 'un QR scanné identifie et sélectionne le même produit éligible', async () => {
    const resultat = await soumettreProduitAvecStatuts(
      {},
      { code: 'QR-1' },
    );

    expect(resultat).toMatchObject({
      produit_id: 'produit-1',
      menage_id: 'menage-1',
      produit: {
        statut_stock: StatutStock.DISTRIBUE,
        codeQr: { statut: StatutCodeQr.DISTRIBUE },
      },
    });
  });

  testCase('distributions', 'exige latitude et longitude GPS valides pour enregistrer le mouvement', async () => {
    const resultat = await validate(Object.assign(new CreateDistributionDto(), {
      produit_id: '11111111-1111-4111-8111-111111111111',
      projet_id: '22222222-2222-4222-8222-222222222222',
      menage_id: '33333333-3333-4333-8333-333333333333',
      canal: CanalDistribution.GRATUIT,
      date_capture_appareil: new Date().toISOString(),
      statut_paiement: 'non_applicable',
    }));

    expect(resultat.map((erreur) => erreur.property)).toEqual(
      expect.arrayContaining(['latitude', 'longitude']),
    );
  });

  testCase('distributions', 'enregistre une distribution par produit tout en gardant le même ménage lié', async () => {
    let productIndex = 0;
    const cree = jest.fn((_entity: Function, donnees: Record<string, unknown>) => ({ ...donnees }));
    const enregistre = jest.fn(async (entity: Function, donnees: Record<string, unknown>) =>
      entity === Distribution
        ? { ...donnees, id: `distribution-${String(donnees.produit_id)}` }
        : donnees,
    );
    const manager = {
      getRepository: jest.fn((entity: Function) => {
        if (entity === Produit) {
          productIndex += 1;
          const produitId = `produit-${productIndex}`;
          const qrId = `qr-${productIndex}`;
          const produit = {
            id: produitId,
            numero_serie: `PM01-00${productIndex}`,
            code_qr_id: qrId,
            statut_stock: StatutStock.EN_STOCK,
            statut_conformite: StatutConformite.VALIDE,
            unites: 1,
          };
          return {
            createQueryBuilder: jest.fn(() => ({
              where: jest.fn().mockReturnThis(),
              setLock: jest.fn().mockReturnThis(),
              getOne: jest.fn().mockResolvedValue(produit),
            })),
            findOne: jest.fn().mockResolvedValue(produit),
            save: jest.fn().mockResolvedValue(produit),
          };
        }
        if (entity === CodeQR) {
          const produitId = `produit-${productIndex}`;
          const qrId = `qr-${productIndex}`;
          return {
            createQueryBuilder: jest.fn(() => ({
              where: jest.fn().mockReturnThis(),
              setLock: jest.fn().mockReturnThis(),
              getOne: jest.fn().mockResolvedValue({
                id: qrId,
                produit_id: produitId,
                statut: StatutCodeQr.ACTIVE,
              }),
            })),
            save: jest.fn(),
          };
        }
        if (entity === Projet) return {
          findOne: jest.fn().mockResolvedValue({ id: 'projet-1', titre: 'Projet', regions: [] }),
          save: jest.fn().mockResolvedValue({}),
        };
        if (entity === Beneficiaire) return { findOne: jest.fn().mockResolvedValue({
          id: 'menage-1', nom_chef_menage: 'Rabe Jean', projet_id: null,
        }), save: jest.fn().mockResolvedValue({}) };
        return {};
      }),
      create: cree,
      save: enregistre,
    };
    const service = new DistributionsService(
      {
        transaction: jest.fn((callback: (tx: typeof manager) => unknown) => callback(manager)),
      } as unknown as DataSource,
      { emit: jest.fn() } as unknown as EventEmitter2,
    );
    Reflect.set(service, 'persisterFichier', jest.fn().mockResolvedValue({
      nom: 'preuve.png',
      chemin: 'mock://preuve.png',
      url: '/uploads/preuves/preuve.png',
      typeMime: 'image/png',
    }));
    const donnees = {
      produit_id: 'produit-1',
      projet_id: 'projet-1',
      menage_id: 'menage-1',
      canal: CanalDistribution.GRATUIT,
      latitude: -18.9,
      longitude: 47.5,
      date_capture_appareil: new Date().toISOString(),
    } as never;
    const fichiers = [{ buffer: Buffer.from('preuve'), mimetype: 'image/png' } as never];

    await service.creer(donnees, fichiers, { id: 'agent-1', role: 'SUPERADMIN' } as never);
    await service.creer(donnees, fichiers, { id: 'agent-1', role: 'SUPERADMIN' } as never);

    const mouvements = cree.mock.calls
      .filter(([entity]) => entity === Distribution)
      .map(([, values]) => values);
    expect(mouvements).toHaveLength(2);
    expect(mouvements).toEqual([
      expect.objectContaining({ produit_id: 'produit-1', menage_id: 'menage-1' }),
      expect.objectContaining({ produit_id: 'produit-2', menage_id: 'menage-1' }),
    ]);
  });
});
