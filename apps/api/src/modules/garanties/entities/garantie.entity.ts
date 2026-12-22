import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Produit } from '../../products/entities/produit.entity';
import { Beneficiaire } from '../../beneficiaires/entities/beneficiaire.entity';
import { User } from '../../identity/users/entities/user.entity';

export enum StatutGarantie {
  ACTIF = 'actif',
  EXPIREE = 'expiree',
}

export const DUREE_GARANTIE_JOURS = 30;
export const DUREE_GARANTIE_MS = DUREE_GARANTIE_JOURS * 24 * 60 * 60 * 1000;

/**
 * Calcule le pourcentage de garantie restant (entre 100 % et 0 %)
 * à partir de la date d'activation et de la date d'expiration.
 */
export function calculerPourcentageGarantie(
  dateActivation: Date,
  dateExpiration: Date,
  referenceDate: Date = new Date(),
): number {
  const debut = new Date(dateActivation).getTime();
  const fin = new Date(dateExpiration).getTime();
  const maintenant = referenceDate.getTime();

  const dureeTotale = fin - debut;
  if (!Number.isFinite(dureeTotale) || dureeTotale <= 0) {
    return 0;
  }

  const restant = fin - maintenant;
  if (restant <= 0) {
    return 0;
  }
  if (restant >= dureeTotale) {
    return 100;
  }

  return Math.round((restant / dureeTotale) * 10000) / 100;
}

@Entity('garanties')
export class Garantie {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'uuid', unique: true })
  produit_id!: string;

  @OneToOne(() => Produit, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'produit_id' })
  produit?: Produit;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  beneficiaire_id?: string | null;

  @ManyToOne(() => Beneficiaire, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'beneficiaire_id' })
  beneficiaire?: Beneficiaire | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  utilisateur_id?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur?: User | null;

  @Column({ type: 'timestamptz' })
  date_activation!: Date;

  @Index()
  @Column({ type: 'timestamptz' })
  date_expiration!: Date;

  @Index()
  @Column({
    type: 'enum',
    enum: StatutGarantie,
    enumName: 'statut_garantie_enum',
    default: StatutGarantie.ACTIF,
  })
  statut!: StatutGarantie;

  @Column({ type: 'double precision', default: 100 })
  pourcentage_restant!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;

  calculerPourcentage(referenceDate: Date = new Date()): number {
    return calculerPourcentageGarantie(
      this.date_activation,
      this.date_expiration,
      referenceDate,
    );
  }
}
