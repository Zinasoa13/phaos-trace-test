import { ConflictException, NotFoundException } from '@nestjs/common';
import { Abonnement } from './entities/abonnement.entity';
import {
  DUREE_ABONNEMENT_JOURS,
  MS_PAR_JOUR,
  StatutAbonnement,
  calculerDateExpirationAbonnement,
  calculerPourcentageRestantAbonnement,
} from './enums/statut-abonnement.enum';
import { AbonnementsService } from './abonnements/abonnements.service';
import { AbonnementsController } from './abonnements/abonnements.controller';

jest.mock('./abonnements.repository', () => ({
  AbonnementsRepository: jest.fn(),
}));

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_HOUR: '0 * * * *' },
}));

jest.mock('@nestjs/passport', () => ({
  AuthGuard: () => class {},
}));

describe('Abonnements - Tâche 1.1 (Modèle, règles 30 jours et Service)', () => {
  describe('StatutAbonnement & règles de calcul', () => {
    it('définit les trois statuts attendus', () => {
      expect(StatutAbonnement.ACTIF).toBe('actif');
      expect(StatutAbonnement.EXPIREE).toBe('expiree');
      expect(StatutAbonnement.SUSPENDU).toBe('suspendu');
      expect(DUREE_ABONNEMENT_JOURS).toBe(30);
    });

    it('calcule la date d’expiration à date_debut + 30 jours', () => {
      const debut = new Date('2026-06-01T10:00:00.000Z');
      const expiration = calculerDateExpirationAbonnement(debut);
      expect(expiration.getTime() - debut.getTime()).toBe(30 * MS_PAR_JOUR);
      expect(expiration.toISOString()).toBe('2026-07-01T10:00:00.000Z');
    });

    it('calcule correctement le pourcentage restant entre 100% et 0%', () => {
      const debut = new Date('2026-06-01T00:00:00.000Z');
      const expiration = calculerDateExpirationAbonnement(debut);

      expect(calculerPourcentageRestantAbonnement(debut, expiration, debut)).toBe(100);

      const miParcours = new Date(debut.getTime() + 15 * MS_PAR_JOUR);
      expect(calculerPourcentageRestantAbonnement(debut, expiration, miParcours)).toBe(50);

      expect(calculerPourcentageRestantAbonnement(debut, expiration, expiration)).toBe(0);

      const apres = new Date(expiration.getTime() + 2 * MS_PAR_JOUR);
      expect(calculerPourcentageRestantAbonnement(debut, expiration, apres)).toBe(0);
    });
  });

  describe('Entité Abonnement', () => {
    it('initialise un cycle de 30 jours et actualise son expiration', () => {
      const abonnement = new Abonnement();
      abonnement.utilisateur_id = 'user-1';
      const debut = new Date('2026-05-01T08:00:00.000Z');

      abonnement.activerCycle30Jours(debut);

      expect(abonnement.statut).toBe(StatutAbonnement.ACTIF);
      expect(abonnement.date_expiration.toISOString()).toBe('2026-05-31T08:00:00.000Z');
      expect(abonnement.pourcentage_restant).toBe(100);
      expect(abonnement.estActifEtValide(new Date(debut.getTime() + 10 * MS_PAR_JOUR))).toBe(true);

      const dateDepassee = new Date(debut.getTime() + 31 * MS_PAR_JOUR);
      abonnement.actualiserEtatEtPourcentage(dateDepassee);

      expect(abonnement.statut).toBe(StatutAbonnement.EXPIREE);
      expect(abonnement.pourcentage_restant).toBe(0);
      expect(abonnement.estActifEtValide(dateDepassee)).toBe(false);
    });

    it('initialise date_expiration (+30 jours) avant insertion si absente', () => {
      const abonnement = new Abonnement();
      abonnement.date_debut = new Date('2026-08-01T00:00:00.000Z');
      abonnement.initialiserCycleAvantInsertion();

      expect(abonnement.date_expiration.toISOString()).toBe('2026-08-31T00:00:00.000Z');
      expect(abonnement.pourcentage_restant).toBe(100);
    });
  });

  describe('AbonnementsService', () => {
    const mockRepo = {
      findById: jest.fn(),
      findByUtilisateurId: jest.fn(),
      findActifByUtilisateurId: jest.fn(),
      findAll: jest.fn(),
      createForUtilisateur: jest.fn(),
      updateStatut: jest.fn(),
      findExpiringBefore: jest.fn(),
      save: jest.fn(),
      saveMany: jest.fn(),
    };

    let service: AbonnementsService;

    beforeEach(() => {
      jest.clearAllMocks();
      service = new AbonnementsService(mockRepo as any);
    });

    it('crée un abonnement si aucun n’existe encore pour l’utilisateur', async () => {
      const created = new Abonnement();
      created.id = 'abo-1';
      created.utilisateur_id = 'user-1';
      created.activerCycle30Jours(new Date('2026-09-01T00:00:00.000Z'));

      mockRepo.findByUtilisateurId.mockResolvedValue(null);
      mockRepo.createForUtilisateur.mockResolvedValue(created);

      const res = await service.createForUtilisateur({ utilisateurId: 'user-1' });
      expect(res).toBe(created);
      expect(mockRepo.createForUtilisateur).toHaveBeenCalledWith({ utilisateurId: 'user-1' });
    });

    it('rejette createForUtilisateur en ConflictException si un abonnement existe déjà', async () => {
      mockRepo.findByUtilisateurId.mockResolvedValue(new Abonnement());

      await expect(
        service.createForUtilisateur({ utilisateurId: 'user-1' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejette findById et updateStatut en NotFoundException si introuvable', async () => {
      mockRepo.findById.mockResolvedValue(null);
      mockRepo.updateStatut.mockResolvedValue(null);

      await expect(service.findById('missing')).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        service.updateStatut('missing', StatutAbonnement.SUSPENDU),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('retourne null dans findActifByUtilisateurId si la date d’expiration est dépassée', async () => {
      const expired = new Abonnement();
      expired.statut = StatutAbonnement.ACTIF;
      expired.date_debut = new Date(Date.now() - 40 * MS_PAR_JOUR);
      expired.date_expiration = new Date(Date.now() - 10 * MS_PAR_JOUR);

      mockRepo.findActifByUtilisateurId.mockResolvedValue(expired);

      const res = await service.findActifByUtilisateurId('user-1');
      expect(res).toBeNull();
    });

    it('activerAbonnementInitial initialise le cycle de 30 jours via EntityManager transactionnel', async () => {
      const dateDebut = new Date('2026-10-01T12:00:00.000Z');
      const txRepo = {
        findOne: jest.fn().mockResolvedValue(null),
        create: jest.fn((data) => Object.assign(new Abonnement(), data)),
        save: jest.fn(async (entity) => Object.assign(entity, { id: 'abo-tx-1' })),
      };
      const manager = {
        getRepository: jest.fn().mockReturnValue(txRepo),
      };

      const res = await service.activerAbonnementInitial('user-client-1', {
        dateDebut,
        manager: manager as any,
      });

      expect(manager.getRepository).toHaveBeenCalledWith(Abonnement);
      expect(res.id).toBe('abo-tx-1');
      expect(res.statut).toBe(StatutAbonnement.ACTIF);
      expect(res.date_debut.getTime()).toBe(dateDebut.getTime());
      expect(res.date_expiration.getTime() - res.date_debut.getTime()).toBe(30 * MS_PAR_JOUR);
      expect(res.pourcentage_restant).toBe(100);
    });

    it('estRoleEligible n’autorise que RESPONSABLE_ENTREPRISE et MINISTERE', () => {
      expect(service.estRoleEligible('RESPONSABLE_ENTREPRISE')).toBe(true);
      expect(service.estRoleEligible('MINISTERE')).toBe(true);
      expect(service.estRoleEligible('SUPERADMIN')).toBe(false);
      expect(service.estRoleEligible('AGENT_TERRAIN')).toBe(false);
      expect(service.estRoleEligible('RESPONSABLE_PRODUIT')).toBe(false);
    });

    it('verifierEtExpirerAbonnements bascule les abonnements échus en EXPIRE', async () => {
      const refDate = new Date('2026-12-01T10:00:00.000Z');
      const echu = new Abonnement();
      echu.id = 'abo-echu-1';
      echu.statut = StatutAbonnement.ACTIF;
      echu.date_debut = new Date('2026-10-30T10:00:00.000Z');
      echu.date_expiration = new Date('2026-11-29T10:00:00.000Z');

      mockRepo.findExpiringBefore.mockResolvedValue([echu]);
      mockRepo.saveMany.mockResolvedValue([echu]);

      const count = await service.verifierEtExpirerAbonnements(refDate);
      expect(count).toBe(1);
      expect(echu.statut).toBe(StatutAbonnement.EXPIREE);
      expect(echu.pourcentage_restant).toBe(0);
      expect(mockRepo.saveMany).toHaveBeenCalledWith([echu]);
    });

    it('listerAbonnements retourne les métadonnées enrichies avec pourcentage temps réel', async () => {
      const refDate = new Date('2026-12-16T00:00:00.000Z');
      const debut = new Date('2026-12-01T00:00:00.000Z');
      const abo = new Abonnement();
      abo.id = 'abo-1';
      abo.utilisateur_id = 'user-1';
      abo.activerCycle30Jours(debut);
      abo.utilisateur = {
        id: 'user-1',
        username: 'resp_ent',
        email: 'resp@entreprise.mg',
        firstName: 'Marc',
        lastName: 'Rabe',
        dolibarrTiersId: '42',
        role: { name: 'RESPONSABLE_ENTREPRISE' },
        organization: { id: 'org-1', name: 'Phaos Partner', code: 'PP-01', type: 'ENTREPRISE' },
      } as any;

      mockRepo.findExpiringBefore.mockResolvedValue([]);
      mockRepo.findAll.mockResolvedValue([abo]);

      const liste = await service.listerAbonnements(undefined, refDate);
      expect(liste).toHaveLength(1);
      expect(liste[0].pourcentage_restant).toBe(50);
      expect(liste[0].jours_restants).toBe(15);
      expect(liste[0].utilisateur?.role).toBe('RESPONSABLE_ENTREPRISE');
      expect(liste[0].utilisateur?.organization?.name).toBe('Phaos Partner');
    });

    it('reactiverAbonnement remet statut=ACTIF, date_debut=now et date_expiration=J+30', async () => {
      const refDate = new Date('2026-12-01T09:00:00.000Z');
      const abo = new Abonnement();
      abo.id = 'abo-exp-1';
      abo.utilisateur_id = 'user-2';
      abo.statut = StatutAbonnement.EXPIREE;
      abo.date_debut = new Date('2026-10-01T09:00:00.000Z');
      abo.date_expiration = new Date('2026-10-31T09:00:00.000Z');

      mockRepo.findById.mockResolvedValue(abo);
      mockRepo.save.mockImplementation(async (entity) => entity);

      const res = await service.reactiverAbonnement('abo-exp-1', refDate);
      expect(res.statut).toBe(StatutAbonnement.ACTIF);
      expect(new Date(res.date_debut).getTime()).toBe(refDate.getTime());
      expect(new Date(res.date_expiration).getTime() - refDate.getTime()).toBe(30 * MS_PAR_JOUR);
      expect(res.pourcentage_restant).toBe(100);
    });

    it('AbonnementsController délègue listerAbonnements et reactiverAbonnement', async () => {
      const controller = new AbonnementsController(service);
      mockRepo.findExpiringBefore.mockResolvedValue([]);
      mockRepo.findAll.mockResolvedValue([]);

      const listResp = await controller.listerAbonnements();
      expect(listResp).toEqual({ success: true, data: [] });

      const abo = new Abonnement();
      abo.id = 'abo-ctrl-1';
      abo.utilisateur_id = 'u-1';
      abo.statut = StatutAbonnement.EXPIREE;
      abo.date_debut = new Date('2026-10-01T00:00:00.000Z');
      abo.date_expiration = new Date('2026-10-31T00:00:00.000Z');
      mockRepo.findById.mockResolvedValue(abo);
      mockRepo.save.mockImplementation(async (e) => e);

      const reactResp = await controller.reactiverAbonnement('abo-ctrl-1');
      expect(reactResp.success).toBe(true);
      expect(reactResp.data.statut).toBe(StatutAbonnement.ACTIF);
    });
  });
});
