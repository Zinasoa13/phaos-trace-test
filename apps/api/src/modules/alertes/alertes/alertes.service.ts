import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Alerte,
  CouleurAlerte,
  GraviteAlerte,
  StatutAlerte,
} from '../entities/alerte.entity';
import { definirGravite, estGraviteImposee } from '../gravite-alerte';

export interface CreerAlerteInput {
  type_anomalie: string;
  gravite: GraviteAlerte;
  couleur: CouleurAlerte;
  description: string;
  code_qr_id?: string;
  numero_serie?: string;
  produit_id?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AlertesService {
  private readonly logger = new Logger(AlertesService.name);

  constructor(
    @InjectRepository(Alerte)
    private readonly alerteRepository: Repository<Alerte>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async creerAlerte(input: CreerAlerteInput): Promise<Alerte> {
    const graviteImposee = estGraviteImposee(input.type_anomalie);
    const gravite = definirGravite(input.type_anomalie);
    const alerte = this.alerteRepository.create({
      ...input,
      ...(graviteImposee
        ? {
            gravite: gravite.gravite,
            niveau_gravite: gravite.niveau_gravite,
            couleur: gravite.couleur,
            metadata: {
              ...(input.metadata ?? {}),
              niveau_gravite: gravite.niveau_gravite,
              score_risque: Math.max(
                Number(input.metadata?.score_risque ?? 0),
                gravite.score_risque_minimum,
              ),
              score_risque_minimum: gravite.score_risque_minimum,
            },
          }
        : {}),
      statut: 'ouverte',
      date_detection: new Date(),
    });

    const enregistree = await this.alerteRepository.save(alerte);

    if (enregistree.couleur === 'rouge') {
      this.logger.warn(
        `ALERTE ROUGE [${enregistree.id}] (${enregistree.type_anomalie}) : ${enregistree.description}`,
      );
      this.eventEmitter.emit('alerte.rouge.created', enregistree);
    } else {
      this.eventEmitter.emit('alerte.created', enregistree);
    }

    return enregistree;
  }

  async obtenirAlertes(filtres?: {
    statut?: StatutAlerte;
    couleur?: CouleurAlerte;
    typeAnomalie?: string;
  }): Promise<Alerte[]> {
    const qb = this.alerteRepository
      .createQueryBuilder('alerte')
      .addSelect(
        "CASE alerte.niveau_gravite WHEN 'CRITIQUE' THEN 3 WHEN 'ELEVEE' THEN 2 WHEN 'MOYENNE' THEN 1 ELSE 0 END",
        'priorite_gravite',
      )
      .orderBy('priorite_gravite', 'DESC')
      .addOrderBy('alerte.date_detection', 'DESC');

    if (filtres?.statut) {
      qb.andWhere('alerte.statut = :statut', { statut: filtres.statut });
    }
    if (filtres?.couleur) {
      qb.andWhere('alerte.couleur = :couleur', { couleur: filtres.couleur });
    }
    if (filtres?.typeAnomalie) {
      qb.andWhere('alerte.type_anomalie = :typeAnomalie', {
        typeAnomalie: filtres.typeAnomalie,
      });
    }
    return qb.getMany();
  }

  async changerStatut(
    id: string,
    statut: StatutAlerte,
  ): Promise<Alerte> {
    const alerte = await this.alerteRepository.findOne({ where: { id } });
    if (!alerte) {
      throw new NotFoundException(`Alerte "${id}" introuvable.`);
    }

    alerte.statut = statut;
    if (statut === 'resolue') {
      alerte.date_resolution = new Date();
    }

    return this.alerteRepository.save(alerte);
  }
}
