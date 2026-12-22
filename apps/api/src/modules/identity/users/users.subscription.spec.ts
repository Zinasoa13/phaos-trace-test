import { AgentType, AuditAction, OrganizationType, RoleName } from '../../../common/enums';
import { Abonnement } from '../../abonnements/entities/abonnement.entity';
import { DUREE_ABONNEMENT_JOURS, MS_PAR_JOUR, StatutAbonnement, estRoleEligibleAbonnement } from '../../abonnements/enums/statut-abonnement.enum';
import { AuditService } from '../../audit/audit.service';
import { UsersService } from './users.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

jest.mock('@nestjs/event-emitter', () => ({
  EventEmitter2: class EventEmitter2 {},
  OnEvent: () => () => undefined,
}));

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_HOUR: '0 * * * *' },
}));

jest.mock('../../abonnements/abonnements.repository', () => ({
  AbonnementsRepository: jest.fn(),
}));

describe('UsersService & AuditService - Tâche 1.2 (Activation auto abonnement)', () => {
  const buildUsersService = (opts?: { failAbonnement?: boolean }) => {
    const serverDate = new Date('2026-12-01T08:00:00.000Z');
    const savedUsers: any[] = [];
    const txUserRepo = {
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (entity) => {
        const saved = { ...entity, id: 'user-created-1', createdAt: serverDate };
        savedUsers.push(saved);
        return saved;
      }),
    };

    const dataSource = {
      transaction: jest.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          getRepository: jest.fn().mockReturnValue(txUserRepo),
        };
        try {
          return await cb(manager);
        } catch (err) {
          savedUsers.length = 0; // simule rollback PostgreSQL
          throw err;
        }
      }),
    };

    const userRepository = {
      findOne: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockImplementation(async () => ({
        id: 'user-created-1',
        username: 'client1',
        email: 'client1@test.org',
        createdAt: serverDate,
      })),
    };

    const rolesService = {
      findById: jest.fn(),
      findByName: jest.fn(),
    };
    const organizationsService = {
      findById: jest.fn(),
    };
    const passwordHasher = { hash: jest.fn().mockResolvedValue('hash') };
    const passwordHashService = { hacherMotDePasse: jest.fn().mockResolvedValue('$2b$12$hash') };
    const passwordGeneratorService = { genererMotDePasse: jest.fn().mockReturnValue('TempPass!123456') };
    const tiersDolibarrService = {
      synchroniserTiers: jest.fn(),
      recupererOuLierTiersProjet: jest.fn(),
    };
    const projetsService = {
      listerParOrganisation: jest.fn().mockResolvedValue([]),
      lierProjetsAOrganisation: jest.fn().mockResolvedValue([]),
    };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const abonnementsService = {
      estRoleEligible: jest.fn((roleName: string) => estRoleEligibleAbonnement(roleName)),
      activerAbonnementInitial: jest.fn(async (utilisateurId: string, options?: any) => {
        if (opts?.failAbonnement) {
          throw new Error('Erreur SQL abonnement simulée');
        }
        const debut = options?.dateDebut ?? new Date();
        const abo = new Abonnement();
        abo.id = 'abo-created-1';
        abo.utilisateur_id = utilisateurId;
        abo.statut = StatutAbonnement.ACTIF;
        abo.date_debut = debut;
        abo.date_expiration = new Date(debut.getTime() + DUREE_ABONNEMENT_JOURS * MS_PAR_JOUR);
        abo.pourcentage_restant = 100;
        return abo;
      }),
    };

    const eventEmitter = { emit: jest.fn() };

    const service = new UsersService(
      userRepository as any,
      rolesService as any,
      organizationsService as any,
      passwordHasher as any,
      passwordHashService as any,
      passwordGeneratorService as any,
      tiersDolibarrService as any,
      projetsService as any,
      auditService as any,
      dataSource as any,
      abonnementsService as any,
      eventEmitter as any,
    );

    return {
      service,
      savedUsers,
      rolesService,
      organizationsService,
      abonnementsService,
      eventEmitter,
      dataSource,
      tiersDolibarrService,
    };
  };

  it.each([
    [RoleName.RESPONSABLE_ENTREPRISE, OrganizationType.ENTREPRISE],
    [RoleName.MINISTERE, OrganizationType.MINISTERE],
  ])(
    'active automatiquement un abonnement Actif (30j) et émet user.client.created pour %s',
    async (roleName, orgType) => {
      const {
        service,
        rolesService,
        organizationsService,
        abonnementsService,
        eventEmitter,
      } = buildUsersService();

      rolesService.findById.mockResolvedValue({ id: 'role-id', name: roleName });
      organizationsService.findById.mockResolvedValue({ id: 'org-id', type: orgType });

      const result = await service.createByAdmin(
        {
          nom_utilisateur: 'client1',
          email: 'client1@test.org',
          prenom: 'Jean',
          nom: 'Client',
          id_role: 'role-id',
          id_organisation: 'org-id',
        },
        'superadmin-1',
      );

      expect(result.utilisateur.id).toBe('user-created-1');
      expect(abonnementsService.activerAbonnementInitial).toHaveBeenCalledTimes(1);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'user.client.created',
        expect.objectContaining({
          utilisateurId: 'user-created-1',
          abonnementId: 'abo-created-1',
          role: roleName,
          statut: StatutAbonnement.ACTIF,
          pourcentageRestant: 100,
        }),
      );
    },
  );

  it.each([
    [RoleName.SUPERADMIN, undefined, undefined],
    [RoleName.AGENT_TERRAIN, OrganizationType.PHAOS, AgentType.INTERNE],
  ])(
    'ne crée aucun abonnement pour %s (exclu du système d’abonnement)',
    async (roleName, orgType, agentType) => {
      const {
        service,
        rolesService,
        organizationsService,
        abonnementsService,
        eventEmitter,
      } = buildUsersService();

      rolesService.findById.mockResolvedValue({ id: 'role-id', name: roleName });
      if (orgType) {
        organizationsService.findById.mockResolvedValue({ id: 'org-id', type: orgType });
      }

      await service.createByAdmin(
        {
          nom_utilisateur: 'nonclient',
          email: 'nonclient@test.org',
          prenom: 'Agent',
          nom: 'Terrain',
          id_role: 'role-id',
          id_organisation: orgType ? 'org-id' : undefined,
          type_agent: agentType,
        },
        'superadmin-1',
      );

      expect(abonnementsService.activerAbonnementInitial).not.toHaveBeenCalled();
      expect(eventEmitter.emit).not.toHaveBeenCalledWith('user.client.created', expect.anything());
    },
  );

  it('annule la création de l’utilisateur (rollback) si l’activation de l’abonnement échoue', async () => {
    const {
      service,
      savedUsers,
      rolesService,
      organizationsService,
      eventEmitter,
    } = buildUsersService({ failAbonnement: true });

    rolesService.findById.mockResolvedValue({ id: 'role-id', name: RoleName.MINISTERE });
    organizationsService.findById.mockResolvedValue({ id: 'org-id', type: OrganizationType.MINISTERE });

    await expect(
      service.createByAdmin(
        {
          nom_utilisateur: 'client-fail',
          email: 'fail@test.org',
          prenom: 'Jean',
          nom: 'Fail',
          id_role: 'role-id',
          id_organisation: 'org-id',
        },
        'superadmin-1',
      ),
    ).rejects.toThrow('Erreur SQL abonnement simulée');

    expect(savedUsers).toHaveLength(0);
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('crée un AGENT_TERRAIN DISTRIBUTEUR sans organisation et force l’ID tiers Dolibarr à null', async () => {
    const {
      service,
      savedUsers,
      rolesService,
      tiersDolibarrService,
    } = buildUsersService();

    rolesService.findById.mockResolvedValue({ id: 'role-id', name: RoleName.AGENT_TERRAIN });

    await service.createByAdmin(
      {
        nom_utilisateur: 'agent-terrain',
        email: 'agent@test.org',
        prenom: 'Agent',
        nom: 'Terrain',
        id_role: 'role-id',
        type_agent: AgentType.DISTRIBUTEUR,
        id_organisation: null,
        dolibarr_tiers_id: '42',
        nom_tiers: 'Tiers interdit pour un agent terrain',
      },
      'superadmin-1',
    );

    expect(savedUsers).toHaveLength(1);
    expect(savedUsers[0].organizationId).toBeUndefined();
    expect(savedUsers[0].dolibarrTiersId).toBeNull();
    expect(tiersDolibarrService.synchroniserTiers).not.toHaveBeenCalled();
    expect(tiersDolibarrService.recupererOuLierTiersProjet).not.toHaveBeenCalled();
  });

  it('AuditService.handleUserClientCreated journalise l’activation initiale de l’abonnement', async () => {
    const mockAuditRepo = {
      create: jest.fn((p) => p),
      save: jest.fn(async (p) => p),
    };
    const auditService = new AuditService(mockAuditRepo as any);
    const debut = new Date('2026-12-01T08:00:00.000Z');
    const expiration = new Date('2026-12-31T08:00:00.000Z');

    await auditService.handleUserClientCreated({
      utilisateurId: 'user-1',
      abonnementId: 'abo-1',
      role: RoleName.MINISTERE,
      organizationId: 'org-1',
      authorId: 'superadmin-1',
      dateDebut: debut,
      dateExpiration: expiration,
      pourcentageRestant: 100,
      statut: StatutAbonnement.ACTIF,
    });

    expect(mockAuditRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.SUBSCRIPTION_CREATE,
        entity: 'Abonnement',
        entityId: 'abo-1',
        details: expect.objectContaining({
          utilisateurId: 'user-1',
          abonnementId: 'abo-1',
          role: RoleName.MINISTERE,
          dateDebut: debut,
          dateExpiration: expiration,
        }),
      }),
    );
  });
});
