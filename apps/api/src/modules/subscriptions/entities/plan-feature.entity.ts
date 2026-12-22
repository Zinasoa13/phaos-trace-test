import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionFeature } from './subscription-feature.entity';

@Entity('plan_features')
@Unique(['planId', 'featureId'])
export class PlanFeature {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid' })
  planId!: string;

  @Index()
  @Column({ type: 'uuid' })
  featureId!: string;

  @ManyToOne(() => SubscriptionPlan, (plan) => plan.planFeatures, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan!: SubscriptionPlan;

  @ManyToOne(() => SubscriptionFeature, (feature) => feature.planFeatures, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'featureId' })
  feature!: SubscriptionFeature;

  @Column({ type: 'boolean', default: true })
  isEnabled!: boolean;

  @Column({ type: 'int', nullable: true })
  limitValue?: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
