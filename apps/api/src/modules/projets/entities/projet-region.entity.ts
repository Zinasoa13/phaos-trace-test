import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Projet } from './projet.entity';

@Entity('projet_regions')
@Index('UQ_projet_regions_projet_region', ['projet_id', 'region'], {
  unique: true,
})
export class ProjetRegion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('IDX_projet_regions_projet_id')
  @Column({ type: 'uuid' })
  projet_id!: string;

  @ManyToOne(() => Projet, (projet) => projet.regionsQuotas, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'projet_id' })
  projet?: Projet;

  @Index('IDX_projet_regions_region')
  @Column({ type: 'varchar', length: 150 })
  region!: string;

  @Column({ type: 'integer' })
  quota_foyers!: number;

  @Column({ type: 'integer', default: 0 })
  foyers_distribues!: number;

  @Column({ type: 'boolean', default: false })
  quota_atteint!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;

  get taux_realisation(): number {
    if (!this.quota_foyers || this.quota_foyers <= 0) return 0;
    return (
      Math.round((this.foyers_distribues / this.quota_foyers) * 10000) / 100
    );
  }
}
