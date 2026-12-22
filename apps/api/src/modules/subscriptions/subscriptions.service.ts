import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Subscription } from './entities/subscription.entity';
import { SubscriptionPlan } from './entities/subscription-plan.entity';
import { SubscriptionFeature } from './entities/subscription-feature.entity';
import { PlanFeature } from './entities/plan-feature.entity';
import { CreateSubscriptionPlanDto } from './dto/create-subscription-plan.dto';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { CreateFeatureDto } from './dto/create-feature.dto';
import { SubscriptionStatus, AuditAction } from '../../common/enums';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class SubscriptionsService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepository: Repository<SubscriptionPlan>,
    @InjectRepository(SubscriptionFeature)
    private readonly featureRepository: Repository<SubscriptionFeature>,
    @InjectRepository(PlanFeature)
    private readonly planFeatureRepository: Repository<PlanFeature>,
    private readonly auditService: AuditService,
  ) {}

  // Gestion des forfaits
  async createPlan(dto: CreateSubscriptionPlanDto): Promise<SubscriptionPlan> {
    const existing = await this.planRepository.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Le forfait avec le code "${dto.code}" existe déjà.`);
    }

    const plan = this.planRepository.create({
      code: dto.code,
      name: dto.name,
      description: dto.description,
      price: dto.price,
      currency: dto.currency || 'EUR',
      durationMonths: dto.durationMonths,
      isActive: dto.isActive !== undefined ? dto.isActive : true,
    });

    const savedPlan = await this.planRepository.save(plan);

    if (dto.featureCodes && dto.featureCodes.length > 0) {
      for (const fCode of dto.featureCodes) {
        const feature = await this.featureRepository.findOne({ where: { code: fCode } });
        if (feature) {
          const pf = this.planFeatureRepository.create({
            planId: savedPlan.id,
            featureId: feature.id,
            isEnabled: true,
          });
          await this.planFeatureRepository.save(pf);
        }
      }
    }

    return this.findPlanById(savedPlan.id);
  }

  async findAllPlans(): Promise<SubscriptionPlan[]> {
    return this.planRepository.find({
      relations: {
        planFeatures: {
          feature: true,
        },
      },
      order: { price: 'ASC' },
    });
  }

  async findPlanById(id: string): Promise<SubscriptionPlan> {
    const plan = await this.planRepository.findOne({
      where: { id },
      relations: {
        planFeatures: {
          feature: true,
        },
      },
    });
    if (!plan) {
      throw new NotFoundException(`Forfait "${id}" introuvable.`);
    }
    return plan;
  }

  // Gestion des fonctionnalités
  async createFeature(dto: CreateFeatureDto): Promise<SubscriptionFeature> {
    const existing = await this.featureRepository.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`La fonctionnalité "${dto.code}" existe déjà.`);
    }

    const feature = this.featureRepository.create(dto);
    return this.featureRepository.save(feature);
  }

  async findAllFeatures(): Promise<SubscriptionFeature[]> {
    return this.featureRepository.find({ order: { name: 'ASC' } });
  }

  // Gestion des abonnements
  async createSubscription(
    dto: CreateSubscriptionDto,
    authorId?: string,
  ): Promise<Subscription> {
    const plan = await this.findPlanById(dto.planId);

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const durationMonths = dto.durationMonths || plan.durationMonths;

    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + durationMonths);

    const subscription = this.subscriptionRepository.create({
      organizationId: dto.organizationId,
      planId: dto.planId,
      status: SubscriptionStatus.ACTIF,
      startDate,
      endDate,
      autoRenew: dto.autoRenew || false,
    });

    const saved = await this.subscriptionRepository.save(subscription);

    await this.auditService.log({
      userId: authorId,
      action: AuditAction.SUBSCRIPTION_CREATE,
      entity: 'Subscription',
      entityId: saved.id,
      organizationId: dto.organizationId,
      details: { planCode: plan.code, startDate, endDate },
    });

    return this.findSubscriptionById(saved.id);
  }

  async renewSubscription(
    subscriptionId: string,
    durationMonths: number,
    authorId?: string,
  ): Promise<Subscription> {
    const sub = await this.findSubscriptionById(subscriptionId);

    const baseDate = new Date(sub.endDate) > new Date() ? new Date(sub.endDate) : new Date();
    baseDate.setMonth(baseDate.getMonth() + durationMonths);

    sub.endDate = baseDate;
    sub.status = SubscriptionStatus.ACTIF;

    const saved = await this.subscriptionRepository.save(sub);

    await this.auditService.log({
      userId: authorId,
      action: AuditAction.SUBSCRIPTION_RENEW,
      entity: 'Subscription',
      entityId: saved.id,
      organizationId: saved.organizationId,
      details: { newEndDate: saved.endDate, renewedMonths: durationMonths },
    });

    return saved;
  }

  async updateStatus(
    subscriptionId: string,
    status: SubscriptionStatus,
    authorId?: string,
  ): Promise<Subscription> {
    const sub = await this.findSubscriptionById(subscriptionId);
    const oldStatus = sub.status;
    sub.status = status;

    const saved = await this.subscriptionRepository.save(sub);

    await this.auditService.log({
      userId: authorId,
      action: AuditAction.SUBSCRIPTION_STATUS_CHANGE,
      entity: 'Subscription',
      entityId: saved.id,
      organizationId: saved.organizationId,
      details: { oldStatus, newStatus: status },
    });

    return saved;
  }

  async findSubscriptionById(id: string): Promise<Subscription> {
    const sub = await this.subscriptionRepository.findOne({
      where: { id },
      relations: {
        organization: true,
        plan: {
          planFeatures: {
            feature: true,
          },
        },
      },
    });
    if (!sub) {
      throw new NotFoundException(`Abonnement "${id}" introuvable.`);
    }
    return sub;
  }

  async findByOrganization(organizationId: string): Promise<Subscription[]> {
    return this.subscriptionRepository.find({
      where: { organizationId },
      relations: {
        plan: {
          planFeatures: {
            feature: true,
          },
        },
      },
      order: { createdAt: 'DESC' },
    });
  }

  async getActiveSubscription(organizationId: string): Promise<Subscription | null> {
    const now = new Date();
    return this.subscriptionRepository.findOne({
      where: {
        organizationId,
        status: SubscriptionStatus.ACTIF,
        startDate: LessThanOrEqual(now),
        endDate: MoreThanOrEqual(now),
      },
      relations: {
        plan: {
          planFeatures: {
            feature: true,
          },
        },
      },
    });
  }

  async hasActiveFeature(organizationId: string, featureCode: string): Promise<boolean> {
    const activeSub = await this.getActiveSubscription(organizationId);
    if (!activeSub) {
      return false;
    }

    if (!activeSub.plan || !activeSub.plan.planFeatures) {
      return false;
    }

    return activeSub.plan.planFeatures.some(
      (pf) => pf.isEnabled && pf.feature && pf.feature.code === featureCode,
    );
  }
}
