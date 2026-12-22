import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { SubscriptionActiveGuard } from './subscription-active.guard';
import { Abonnement } from '../../modules/abonnements/entities/abonnement.entity';
import {
  MS_PAR_JOUR,
  StatutAbonnement,
} from '../../modules/abonnements/enums/statut-abonnement.enum';

jest.mock('../../modules/abonnements/abonnements.repository', () => ({
  AbonnementsRepository: jest.fn(),
}));

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_HOUR: '0 * * * *' },
}));

describe('SubscriptionActiveGuard - Tâche 1.4', () => {
  const mockAbonnementsService = {
    findByUtilisateurId: jest.fn(),
    save: jest.fn(),
  };

  let guard: SubscriptionActiveGuard;

  const mockContext = (user?: any): ExecutionContext =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new SubscriptionActiveGuard(mockAbonnementsService as any);
  });

  it('laisse passer SUPERADMIN et AGENT_TERRAIN sans contrôle d’abonnement', async () => {
    await expect(
      guard.canActivate(mockContext({ id: 'sa-1', role: { name: 'SUPERADMIN' } })),
    ).resolves.toBe(true);

    await expect(
      guard.canActivate(mockContext({ id: 'fa-1', role: { name: 'AGENT_TERRAIN' } })),
    ).resolves.toBe(true);

    expect(mockAbonnementsService.findByUtilisateurId).not.toHaveBeenCalled();
  });

  it('autorise RESPONSABLE_ENTREPRISE / MINISTERE avec un abonnement actif et non expiré', async () => {
    const abo = new Abonnement();
    abo.utilisateur_id = 'cm-1';
    abo.activerCycle30Jours(new Date());

    mockAbonnementsService.findByUtilisateurId.mockResolvedValue(abo);

    await expect(
      guard.canActivate(mockContext({ id: 'cm-1', role: { name: 'RESPONSABLE_ENTREPRISE' } })),
    ).resolves.toBe(true);
  });

  it('rejette en 403 SUBSCRIPTION_EXPIRED si aucun abonnement n’est associé', async () => {
    mockAbonnementsService.findByUtilisateurId.mockResolvedValue(null);

    try {
      await guard.canActivate(mockContext({ id: 'ministere-1', role: { name: 'MINISTERE' } }));
      fail('Devrait lever ForbiddenException');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toEqual(
        expect.objectContaining({
          statusCode: 403,
          code: 'SUBSCRIPTION_EXPIRED',
        }),
      );
    }
  });

  it('rejette en 403 SUBSCRIPTION_EXPIRED et marque EXPIRE si la date d’expiration est dépassée', async () => {
    const abo = new Abonnement();
    abo.utilisateur_id = 'min-1';
    abo.statut = StatutAbonnement.ACTIF;
    abo.date_debut = new Date(Date.now() - 35 * MS_PAR_JOUR);
    abo.date_expiration = new Date(Date.now() - 5 * MS_PAR_JOUR);

    mockAbonnementsService.findByUtilisateurId.mockResolvedValue(abo);
    mockAbonnementsService.save.mockResolvedValue(abo);

    try {
      await guard.canActivate(mockContext({ id: 'min-1', role: { name: 'MINISTERE' } }));
      fail('Devrait lever ForbiddenException');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toEqual(
        expect.objectContaining({
          statusCode: 403,
          code: 'SUBSCRIPTION_EXPIRED',
        }),
      );
      expect(abo.statut).toBe(StatutAbonnement.EXPIREE);
      expect(mockAbonnementsService.save).toHaveBeenCalledWith(abo);
    }
  });

  it('rejette en 403 SUBSCRIPTION_EXPIRED si l’abonnement est suspendu', async () => {
    const abo = new Abonnement();
    abo.utilisateur_id = 'cm-2';
    abo.activerCycle30Jours(new Date());
    abo.suspendre();

    mockAbonnementsService.findByUtilisateurId.mockResolvedValue(abo);

    await expect(
      guard.canActivate(mockContext({ id: 'cm-2', role: { name: 'RESPONSABLE_ENTREPRISE' } })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
