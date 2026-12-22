import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AlerteAnomalie,
  GraviteAlerte,
  CouleurAlerte,
  StatutAlerte,
  TypeAnomalie,
} from '../entities/alerte-anomalie.entity';
import { AuditService } from '../../audit/audit.service';
import { QrAlertsGateway } from '../qr-alerts.gateway';
import { definirGravite } from '../../alertes/gravite-alerte';

export interface DeclencherAlerteParams {
  type_anomalie?: string;
  description: string;
  code_qr_id?: string;
  numero_serie?: string;
  produit_id?: string;
  mouvement_id?: string;
  mouvement_type?: string;
  metadata?: Record<string, unknown>;
  userId?: string;
}

/**
 * Service de gestion des alertes et anomalies critiques (Tâche 4.2).
 */
@Injectable()
export class AlerteAnomalieService {
  private readonly logger = new Logger(AlerteAnomalieService.name);

  constructor(
    @InjectRepository(AlerteAnomalie)
    private readonly alerteRepository: Repository<AlerteAnomalie>,
    private readonly auditService: AuditService,
    private readonly qrAlertsGateway: QrAlertsGateway,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Déclenche une anomalie avec la gravité imposée par son type.
   *
   * 1. Insère l'enregistrement dans la table `alertes_anomalies`.
   * 2. Journalise l'incident de sécurité dans les logs d'audit avec les métadonnées produit.
   * 3. Émet un événement WebSocket temps réel vers l'interface Superadmin.
   */
  async declencherAlerte(params: DeclencherAlerteParams): Promise<AlerteAnomalie> {
    const typeAnomalie = params.type_anomalie || TypeAnomalie.DOUBLON_QR;
    if (params.code_qr_id && typeAnomalie === TypeAnomalie.DOUBLON_QR) {
      const existante = await this.alerteRepository.findOne({
        where: [
          {
            type_anomalie: typeAnomalie,
            code_qr_id: params.code_qr_id,
            statut: StatutAlerte.OUVERTE,
          },
          {
            type_anomalie: typeAnomalie,
            code_qr_id: params.code_qr_id,
            statut: StatutAlerte.EN_COURS,
          },
        ],
        order: { date_detection: 'DESC' },
      });
      if (existante) return existante;
    }

    const gravite = definirGravite(typeAnomalie, 'CRITIQUE');
    const alerte = this.alerteRepository.create({
      type_anomalie: typeAnomalie,
      gravite: gravite.gravite as GraviteAlerte,
      niveau_gravite: gravite.niveau_gravite,
      couleur: gravite.couleur as CouleurAlerte,
      statut: StatutAlerte.OUVERTE,
      description: params.description,
      code_qr_id: params.code_qr_id,
      numero_serie: params.numero_serie,
      produit_id: params.produit_id,
      mouvement_id: params.mouvement_id,
      mouvement_type: params.mouvement_type,
      metadata: {
        ...(params.metadata ?? {}),
        niveau_gravite: gravite.niveau_gravite,
        score_risque: Math.max(
          Number(params.metadata?.score_risque ?? 0),
          gravite.score_risque_minimum,
        ),
        score_risque_minimum: gravite.score_risque_minimum,
      },
      date_detection: new Date(),
    });

    const alerteSauvegardee = await this.alerteRepository.save(alerte);
    this.logger.warn(
      `[AlerteAnomalie] Anomalie ${gravite.niveau_gravite} créée : id=${alerteSauvegardee.id}, type=${typeAnomalie}, n° série=${params.numero_serie}`,
    );

    // 2. Journalisation de l'incident de sécurité dans les logs d'audit
    try {
      await this.auditService.log({
        userId: params.userId,
        action: 'ANOMALIE_DETECTEE',
        entity: typeAnomalie === TypeAnomalie.DOUBLON_QR ? 'CodeQR' : 'Anomalie',
        entityId: params.code_qr_id,
        details: {
          alerte_id: alerteSauvegardee.id,
          type_anomalie: typeAnomalie,
          gravite: gravite.gravite,
          niveau_gravite: gravite.niveau_gravite,
          couleur: gravite.couleur,
          numero_serie: params.numero_serie,
          produit_id: params.produit_id,
          motif: params.description,
          metadata: params.metadata,
        },
      });
    } catch (auditErr) {
      this.logger.error(`Erreur lors de la journalisation d'audit: ${auditErr}`);
    }

    // 3. Émission de l'alerte temps réel via WebSocket vers le Superadmin
    try {
      this.qrAlertsGateway.emettreAlerte(alerteSauvegardee);
    } catch (wsErr) {
      this.logger.error(`Erreur émission WebSocket alerte: ${wsErr}`);
    }

    // 4. Événement interne (notifications ciblées Superadmin / entreprise)
    this.eventEmitter?.emit('anomalie.detectee', alerteSauvegardee);

    return alerteSauvegardee;
  }

  /**
   * Récupère les anomalies actives, triées par priorité de gravité puis date.
   */
  async obtenirAlertes(filtres?: {
    statut?: StatutAlerte;
    couleur?: CouleurAlerte;
    limite?: number;
  }): Promise<AlerteAnomalie[]> {
    const qb = this.alerteRepository
      .createQueryBuilder('alerte')
      .addSelect(
        "CASE alerte.niveau_gravite WHEN 'CRITIQUE' THEN 3 WHEN 'ELEVEE' THEN 2 WHEN 'MOYENNE' THEN 1 ELSE 0 END",
        'priorite_gravite',
      )
      .orderBy('priorite_gravite', 'DESC')
      .addOrderBy('alerte.date_detection', 'DESC')
      // 500 : les anomalies « données ménage » (une par ménage) ne doivent
      // pas masquer les autres anomalies actives.
      .take(filtres?.limite || 500);

    if (filtres?.statut) {
      qb.andWhere('alerte.statut = :statut', { statut: filtres.statut });
    } else {
      qb.andWhere('alerte.statut IN (:...statuts)', {
        statuts: [StatutAlerte.OUVERTE, StatutAlerte.EN_COURS],
      });
    }

    if (filtres?.couleur) {
      qb.andWhere('alerte.couleur = :couleur', { couleur: filtres.couleur });
    }

    return qb.getMany();
  }

  /**
   * Récupère une alerte par son identifiant UUID.
   */
  async obtenirAlerteParId(id: string): Promise<AlerteAnomalie> {
    const alerte = await this.alerteRepository.findOne({ where: { id } });
    if (!alerte) {
      throw new NotFoundException(`Alerte avec l'identifiant "${id}" introuvable.`);
    }
    return alerte;
  }

  /**
   * Met à jour le statut d'une alerte (ex: 'en_cours', 'resolue').
   */
  async changerStatut(id: string, statut: StatutAlerte): Promise<AlerteAnomalie> {
    const alerte = await this.obtenirAlerteParId(id);
    alerte.statut = statut;
    if (statut === StatutAlerte.RESOLUE) {
      alerte.date_resolution = new Date();
    }
    const alerteMiseAJour = await this.alerteRepository.save(alerte);
    this.qrAlertsGateway.emettreAlerteMiseAJour(alerteMiseAJour);
    this.eventEmitter?.emit('alerte.updated', alerteMiseAJour);
    return alerteMiseAJour;
  }

  async traiter(id: string): Promise<AlerteAnomalie> {
    const alerte = await this.obtenirAlerteParId(id);
    alerte.statut = StatutAlerte.TRAITEE;
    alerte.traitee_le = new Date();
    alerte.date_resolution = alerte.traitee_le;
    const alerteTraitee = await this.alerteRepository.save(alerte);
    this.qrAlertsGateway.emettreAlerteMiseAJour(alerteTraitee);
    this.eventEmitter?.emit('anomalie.traitee', alerteTraitee);
    return alerteTraitee;
  }

  /**
   * Tâche 4.3 — Met à jour l'anomalie liée à un produit dont le QR code est régénéré.
   * Bascule le statut à 'en_cours' et consigne les détails de la régénération dans les métadonnées.
   */
  async marquerRegenerationEnCours(
    produitId: string,
    details: {
      ancienCodeQrId?: string;
      nouveauCodeQrId: string;
      nouveauCode: string;
      dateRegeneration: Date;
    },
  ): Promise<AlerteAnomalie | null> {
    const alerte = await this.alerteRepository.findOne({
      where: [
        { produit_id: produitId, statut: StatutAlerte.OUVERTE },
        { produit_id: produitId, statut: StatutAlerte.EN_COURS },
      ],
      order: { date_detection: 'DESC' },
    });

    if (!alerte) {
      return null;
    }

    alerte.statut = StatutAlerte.EN_COURS;
    alerte.metadata = {
      ...(alerte.metadata || {}),
      regeneration: {
        ancien_code_qr_id: details.ancienCodeQrId,
        nouveau_code_qr_id: details.nouveauCodeQrId,
        nouveau_code: details.nouveauCode,
        date_regeneration: details.dateRegeneration.toISOString(),
      },
    };
    alerte.description = `${alerte.description} [Régénération en cours : nouveau QR ${details.nouveauCode}]`;

    const alerteMiseAJour = await this.alerteRepository.save(alerte);
    this.qrAlertsGateway.emettreAlerteMiseAJour(alerteMiseAJour);
    this.logger.log(
      `[AlerteAnomalie] Anomalie ${alerte.id} mise à jour en 'en_cours' suite à la régénération du produit ${produitId}`,
    );

    return alerteMiseAJour;
  }

  /**
   * Tâche 4.4 — Journalise l'audit lors de l'activation en masse de QR codes.
   */
  async enregistrerAudit(params: {
    nombreActives: number;
    userId?: string;
    details?: Record<string, any>;
  }): Promise<void> {
    try {
      await this.auditService.log({
        userId: params.userId,
        action: 'ACTIVATION_MASSE_QR',
        entity: 'CodeQR',
        details: {
          nombreActives: params.nombreActives,
          date_activation: new Date().toISOString(),
          ...(params.details || {}),
        },
      });
    } catch (err) {
      this.logger.error(
        `Erreur lors de l'enregistrement de l'audit d'activation en masse: ${err}`,
      );
    }
  }
}
