import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import {
  Abonnement,
  DUREE_ABONNEMENT_JOURS,
  StatutAbonnement,
} from './entities/abonnement.entity';

export interface CreateAbonnementOptions {
  utilisateurId: string;
  dateDebut?: Date;
  dureeJours?: number;
  statut?: StatutAbonnement;
}

@Injectable()
export class AbonnementsRepository {
  constructor(
    @InjectRepository(Abonnement)
    private readonly repository: Repository<Abonnement>,
  ) {}

  async findById(id: string, includeUtilisateur = false): Promise<Abonnement | null> {
    return this.repository.findOne({
      where: { id },
      relations: includeUtilisateur
        ? { utilisateur: { role: true, organization: true } }
        : undefined,
    });
  }

  async findAll(statut?: StatutAbonnement): Promise<Abonnement[]> {
    return this.repository.find({
      where: statut ? { statut } : undefined,
      relations: { utilisateur: { role: true, organization: true } },
      order: { date_creation: 'DESC' },
    });
  }

  async findByUtilisateurId(
    utilisateurId: string,
    includeUtilisateur = false,
  ): Promise<Abonnement | null> {
    return this.repository.findOne({
      where: { utilisateur_id: utilisateurId },
      relations: includeUtilisateur ? { utilisateur: true } : undefined,
    });
  }

  async findActifByUtilisateurId(utilisateurId: string): Promise<Abonnement | null> {
    return this.repository.findOne({
      where: {
        utilisateur_id: utilisateurId,
        statut: StatutAbonnement.ACTIF,
      },
    });
  }

  async createForUtilisateur(options: CreateAbonnementOptions): Promise<Abonnement> {
    const dateDebut = options.dateDebut ? new Date(options.dateDebut.getTime()) : new Date();
    const dureeJours = options.dureeJours ?? DUREE_ABONNEMENT_JOURS;
    const dateExpiration = Abonnement.calculerDateExpiration30Jours(dateDebut, dureeJours);

    const abonnement = this.repository.create({
      utilisateur_id: options.utilisateurId,
      date_debut: dateDebut,
      date_expiration: dateExpiration,
      statut: options.statut ?? StatutAbonnement.ACTIF,
    });

    abonnement.pourcentage_restant = abonnement.calculerPourcentageRestant(dateDebut);
    return this.repository.save(abonnement);
  }

  async updateStatut(
    id: string,
    statut: StatutAbonnement,
    referenceDate: Date = new Date(),
  ): Promise<Abonnement | null> {
    const abonnement = await this.findById(id);
    if (!abonnement) {
      return null;
    }

    if (statut === StatutAbonnement.ACTIF) {
      abonnement.activerCycle30Jours(referenceDate);
    } else if (statut === StatutAbonnement.SUSPENDU) {
      abonnement.suspendre();
    } else {
      abonnement.marquerExpire();
    }

    return this.repository.save(abonnement);
  }

  async findExpiringBefore(
    dateLimite: Date,
    statut: StatutAbonnement = StatutAbonnement.ACTIF,
  ): Promise<Abonnement[]> {
    return this.repository.find({
      where: {
        statut,
        date_expiration: LessThanOrEqual(dateLimite),
      },
      relations: { utilisateur: true },
      order: { date_expiration: 'ASC' },
    });
  }

  async save(abonnement: Abonnement): Promise<Abonnement> {
    return this.repository.save(abonnement);
  }

  async saveMany(abonnements: Abonnement[]): Promise<Abonnement[]> {
    if (abonnements.length === 0) {
      return [];
    }
    return this.repository.save(abonnements);
  }
}