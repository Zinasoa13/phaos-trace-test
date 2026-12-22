import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EntityManager } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AbonnementsRepository,
  CreateAbonnementOptions,
} from '../abonnements.repository';
import { Abonnement } from '../entities/abonnement.entity';
import {
  DUREE_ABONNEMENT_JOURS,
  MS_PAR_JOUR,
  StatutAbonnement,
  calculerDateExpirationAbonnement,
  calculerPourcentageRestantAbonnement,
  estRoleEligibleAbonnement,
} from '../enums/statut-abonnement.enum';

export interface ActiverAbonnementInitialOptions {
  dateDebut?: Date;
  dureeJours?: number;
  manager?: EntityManager;
}

export interface AbonnementClientEnrichi {
  id: string;
  utilisateur_id: string;
  statut: StatutAbonnement;
  date_debut: Date;
  date_expiration: Date;
  pourcentage_restant: number;
  jours_restants: number;
  date_creation: Date;
  date_mise_a_jour: Date;
  utilisateur: {
    id: string;
    username: string;
    email: string;
    firstName: string;
    lastName: string;
    dolibarrTiersId?: string | null;
    role: string | null;
    organization: {
      id: string;
      name: string;
      code?: string;
      type?: string;
    } | null;
  } | null;
}

/**
 * Service métier encapsulant l'accès aux abonnements clients, le calcul du
 * pourcentage restant, la tâche planifiée d'expiration et la réactivation.
 */
@Injectable()
export class AbonnementsService {
  private readonly logger = new Logger(AbonnementsService.name);

  constructor(
    private readonly abonnementsRepository: AbonnementsRepository,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Indique si le rôle est soumis au cycle d'abonnement client.
   */
  estRoleEligible(roleName: string): boolean {
    return estRoleEligibleAbonnement(roleName);
  }

  /**
   * Formate un abonnement avec calcul en temps réel du pourcentage restant
   * et métadonnées du client (utilisateur, rôle, organisation).
   */
  private mapperAbonnementEnrichi(
    abonnement: Abonnement,
    referenceDate: Date = new Date(),
  ): AbonnementClientEnrichi {
    const pourcentage = this.calculerPourcentageRestant(
      abonnement.date_debut,
      abonnement.date_expiration,
      referenceDate,
    );
    const msRestants = Math.max(
      0,
      new Date(abonnement.date_expiration).getTime() - referenceDate.getTime(),
    );
    const joursRestants = Math.ceil(msRestants / MS_PAR_JOUR);

    return {
      id: abonnement.id,
      utilisateur_id: abonnement.utilisateur_id,
      statut: abonnement.statut,
      date_debut: abonnement.date_debut,
      date_expiration: abonnement.date_expiration,
      pourcentage_restant: pourcentage,
      jours_restants: abonnement.statut === StatutAbonnement.ACTIF ? joursRestants : 0,
      date_creation: abonnement.date_creation,
      date_mise_a_jour: abonnement.date_mise_a_jour,
      utilisateur: abonnement.utilisateur
        ? {
            id: abonnement.utilisateur.id,
            username: abonnement.utilisateur.username,
            email: abonnement.utilisateur.email,
            firstName: abonnement.utilisateur.firstName,
            lastName: abonnement.utilisateur.lastName,
            dolibarrTiersId: abonnement.utilisateur.dolibarrTiersId,
            role: abonnement.utilisateur.role?.name ?? null,
            organization: abonnement.utilisateur.organization
              ? {
                  id: abonnement.utilisateur.organization.id,
                  name: abonnement.utilisateur.organization.name,
                  code: abonnement.utilisateur.organization.code,
                  type: abonnement.utilisateur.organization.type,
                }
              : null,
          }
        : null,
    };
  }

  /**
   * Tâche 1.2 — Initialise et active l'abonnement initial d'un mois (30 jours)
   * lors de la création d'un compte client éligible.
   * Supporte une transaction TypeORM en cours via `options.manager`.
   */
  async activerAbonnementInitial(
    utilisateurId: string,
    options?: ActiverAbonnementInitialOptions,
  ): Promise<Abonnement> {
    const dateDebut = options?.dateDebut
      ? new Date(options.dateDebut.getTime())
      : new Date();
    const dureeJours = options?.dureeJours ?? DUREE_ABONNEMENT_JOURS;
    const dateExpiration = calculerDateExpirationAbonnement(
      dateDebut,
      dureeJours,
    );
    const pourcentageRestant = calculerPourcentageRestantAbonnement(
      dateDebut,
      dateExpiration,
      dateDebut,
    );

    if (options?.manager) {
      const repo = options.manager.getRepository(Abonnement);
      const existant = await repo.findOne({
        where: { utilisateur_id: utilisateurId },
      });
      if (existant) {
        throw new ConflictException(
          `Un abonnement existe déjà pour l'utilisateur "${utilisateurId}".`,
        );
      }

      const abonnement = repo.create({
        utilisateur_id: utilisateurId,
        statut: StatutAbonnement.ACTIF,
        date_debut: dateDebut,
        date_expiration: dateExpiration,
        pourcentage_restant: pourcentageRestant,
      });

      return repo.save(abonnement);
    }

    const abonnement = await this.createForUtilisateur({
      utilisateurId,
      dateDebut,
      dureeJours,
      statut: StatutAbonnement.ACTIF,
    });
    this.emettreMiseAJour(abonnement);
    return abonnement;
  }

  /**
   * Tâche 1.3 — Tâche planifiée vérifiant périodiquement les abonnements actifs
   * arrivés à expiration et les basculant automatiquement en statut `expire`.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async verifierEtExpirerAbonnements(
    referenceDate: Date = new Date(),
  ): Promise<number> {
    const echus = await this.abonnementsRepository.findExpiringBefore(
      referenceDate,
      StatutAbonnement.ACTIF,
    );

    if (echus.length === 0) {
      return 0;
    }

    for (const abonnement of echus) {
      abonnement.marquerExpire();
    }

    await this.abonnementsRepository.saveMany(echus);
    for (const abonnement of echus) {
      this.emettreMiseAJour(abonnement);
    }
    this.logger.warn(
      `[CRON ABONNEMENTS] ${echus.length} abonnement(s) arrivé(s) à échéance basculé(s) en statut EXPIRE.`,
    );
    return echus.length;
  }

  /**
   * Tâche 1.3 — Retourne tous les abonnements clients enrichis des métadonnées
   * utilisateur/rôle/organisation avec calcul en temps réel du pourcentage restant.
   */
  async listerAbonnements(
    statut?: StatutAbonnement,
    referenceDate: Date = new Date(),
  ): Promise<AbonnementClientEnrichi[]> {
    // Synchronise à la volée les abonnements échus avant restitution
    await this.verifierEtExpirerAbonnements(referenceDate);

    const abonnements = await this.abonnementsRepository.findAll(statut);
    return abonnements.map((abo) =>
      this.mapperAbonnementEnrichi(abo, referenceDate),
    );
  }

  /**
   * Tâche 1.3 — Réactive un abonnement pour un nouveau cycle d'un mois (J+30)
   * à compter de l'instant présent (statut = ACTIF, date_debut = now, date_expiration = now + 30j).
   */
  async reactiverAbonnement(
    id: string,
    referenceDate: Date = new Date(),
  ): Promise<AbonnementClientEnrichi> {
    const abonnement = await this.abonnementsRepository.findById(id, true);
    if (!abonnement) {
      throw new NotFoundException(`Abonnement "${id}" introuvable.`);
    }

    abonnement.activerCycle30Jours(referenceDate, DUREE_ABONNEMENT_JOURS);
    const sauvegarde = await this.abonnementsRepository.save(abonnement);
    this.emettreMiseAJour(sauvegarde);

    // Conserve les relations utilisateur chargées pour la réponse enrichie
    sauvegarde.utilisateur = abonnement.utilisateur;

    this.logger.log(
      `[ABONNEMENT RÉACTIVÉ] Abonnement ${sauvegarde.id} réactivé jusqu'au ${sauvegarde.date_expiration.toISOString()} pour l'utilisateur ${sauvegarde.utilisateur_id}.`,
    );

    return this.mapperAbonnementEnrichi(sauvegarde, referenceDate);
  }

  private emettreMiseAJour(abonnement: Abonnement): void {
    this.eventEmitter?.emit('abonnement.mis_a_jour', {
      abonnement_id: abonnement.id,
      utilisateur_id: abonnement.utilisateur_id,
      statut: abonnement.statut,
      date_debut: abonnement.date_debut,
      date_expiration: abonnement.date_expiration,
    });
  }

  /**
   * Tâche 1.6 — Retourne l'état d'abonnement de l'utilisateur connecté
   * pour affichage dans l'en-tête client (Web & Mobile).
   */
  async obtenirMonAbonnement(
    utilisateurId: string,
    roleName?: string,
    referenceDate: Date = new Date(),
  ) {
    const estSoumis = roleName ? this.estRoleEligible(roleName) : true;
    if (!estSoumis) {
      return {
        est_soumis_abonnement: false,
        est_actif: true,
        statut: StatutAbonnement.ACTIF,
        pourcentage_restant: 100,
        jours_restants: DUREE_ABONNEMENT_JOURS,
        date_debut: null,
        date_expiration: null,
      };
    }

    const abonnement = await this.abonnementsRepository.findByUtilisateurId(
      utilisateurId,
      false,
    );

    if (!abonnement) {
      return {
        est_soumis_abonnement: true,
        est_actif: false,
        statut: StatutAbonnement.EXPIREE,
        pourcentage_restant: 0,
        jours_restants: 0,
        date_debut: null,
        date_expiration: null,
      };
    }

    abonnement.actualiserEtatEtPourcentage(referenceDate);
    const estActif = abonnement.estActifEtValide(referenceDate);
    const msRestants = Math.max(
      0,
      new Date(abonnement.date_expiration).getTime() - referenceDate.getTime(),
    );

    return {
      id: abonnement.id,
      est_soumis_abonnement: true,
      est_actif: estActif,
      statut: abonnement.statut,
      pourcentage_restant: abonnement.pourcentage_restant,
      jours_restants: estActif ? Math.ceil(msRestants / MS_PAR_JOUR) : 0,
      date_debut: abonnement.date_debut,
      date_expiration: abonnement.date_expiration,
    };
  }

  async findById(id: string, includeUtilisateur = false): Promise<Abonnement> {
    const abonnement = await this.abonnementsRepository.findById(
      id,
      includeUtilisateur,
    );
    if (!abonnement) {
      throw new NotFoundException(`Abonnement "${id}" introuvable.`);
    }
    return abonnement;
  }

  async findByUtilisateurId(
    utilisateurId: string,
    includeUtilisateur = false,
  ): Promise<Abonnement | null> {
    return this.abonnementsRepository.findByUtilisateurId(
      utilisateurId,
      includeUtilisateur,
    );
  }

  async findActifByUtilisateurId(utilisateurId: string): Promise<Abonnement | null> {
    const abonnement = await this.abonnementsRepository.findActifByUtilisateurId(
      utilisateurId,
    );
    if (!abonnement || !abonnement.estActifEtValide()) {
      return null;
    }
    return abonnement;
  }

  async findAll(statut?: StatutAbonnement): Promise<Abonnement[]> {
    return this.abonnementsRepository.findAll(statut);
  }

  async createForUtilisateur(options: CreateAbonnementOptions): Promise<Abonnement> {
    const existant = await this.abonnementsRepository.findByUtilisateurId(
      options.utilisateurId,
    );
    if (existant) {
      throw new ConflictException(
        `Un abonnement existe déjà pour l'utilisateur "${options.utilisateurId}".`,
      );
    }

    return this.abonnementsRepository.createForUtilisateur(options);
  }

  async updateStatut(
    id: string,
    statut: StatutAbonnement,
    referenceDate: Date = new Date(),
  ): Promise<Abonnement> {
    const misAJour = await this.abonnementsRepository.updateStatut(
      id,
      statut,
      referenceDate,
    );
    if (!misAJour) {
      throw new NotFoundException(`Abonnement "${id}" introuvable.`);
    }
    return misAJour;
  }

  async findExpiringBefore(
    dateLimite: Date,
    statut: StatutAbonnement = StatutAbonnement.ACTIF,
  ): Promise<Abonnement[]> {
    return this.abonnementsRepository.findExpiringBefore(dateLimite, statut);
  }

  async save(abonnement: Abonnement): Promise<Abonnement> {
    return this.abonnementsRepository.save(abonnement);
  }

  calculerDateExpiration(
    dateDebut: Date,
    dureeJours: number = DUREE_ABONNEMENT_JOURS,
  ): Date {
    return calculerDateExpirationAbonnement(dateDebut, dureeJours);
  }

  calculerPourcentageRestant(
    dateDebut: Date,
    dateExpiration: Date,
    referenceDate: Date = new Date(),
  ): number {
    return calculerPourcentageRestantAbonnement(
      dateDebut,
      dateExpiration,
      referenceDate,
    );
  }
}
