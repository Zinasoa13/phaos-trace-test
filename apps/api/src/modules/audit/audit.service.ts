import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { AuditAction } from '../../common/enums';

export interface CreateAuditLogParams {
  userId?: string;
  action: string;
  entity: string;
  entityId?: string;
  organizationId?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, any>;
}

export interface UserClientCreatedEventPayload {
  utilisateurId: string;
  abonnementId: string;
  role: string;
  organizationId?: string;
  authorId?: string;
  dateDebut: Date | string;
  dateExpiration: Date | string;
  pourcentageRestant?: number;
  statut?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
  ) {}

  async log(params: CreateAuditLogParams): Promise<AuditLog> {
    const log = this.auditRepository.create(params);
    return this.auditRepository.save(log);
  }

  /**
   * Tâche 1.2 — Écoute l'événement interne `user.client.created` pour journaliser en audit
   * l'activation initiale de l'abonnement client d'un mois.
   */
  @OnEvent('user.client.created')
  async handleUserClientCreated(
    payload: UserClientCreatedEventPayload,
  ): Promise<void> {
    try {
      await this.log({
        userId: payload.authorId ?? payload.utilisateurId,
        action: AuditAction.SUBSCRIPTION_CREATE,
        entity: 'Abonnement',
        entityId: payload.abonnementId,
        organizationId: payload.organizationId,
        details: {
          event: 'user.client.created',
          utilisateurId: payload.utilisateurId,
          abonnementId: payload.abonnementId,
          role: payload.role,
          statut: payload.statut ?? 'actif',
          dateDebut: payload.dateDebut,
          dateExpiration: payload.dateExpiration,
          pourcentageRestant: payload.pourcentageRestant ?? 100,
        },
      });
      this.logger.log(
        `[AUDIT ABONNEMENT] Compte client ${payload.utilisateurId} (rôle: ${payload.role}) — abonnement ${payload.abonnementId} activé jusqu'au ${new Date(payload.dateExpiration).toISOString()}.`,
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Erreur lors de la journalisation d'audit pour user.client.created (${payload.utilisateurId}) : ${msg}`,
      );
    }
  }

  async findAll(limit = 100, offset = 0, organizationId?: string): Promise<[AuditLog[], number]> {
    const qb = this.auditRepository.createQueryBuilder('audit')
      .leftJoinAndSelect('audit.user', 'user')
      .orderBy('audit.createdAt', 'DESC')
      .take(limit)
      .skip(offset);

    if (organizationId) {
      qb.where('audit.organizationId = :organizationId', { organizationId });
    }

    return qb.getManyAndCount();
  }
}
