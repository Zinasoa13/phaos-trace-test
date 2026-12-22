import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PiecePreuve } from '../../../proofs/entities/piece-preuve.entity';
import { Produit } from '../../../products/entities/produit.entity';
import { Beneficiaire } from '../../../beneficiaires/entities/beneficiaire.entity';

export enum CanalDistribution {
  GRATUIT = 'gratuit',
  SUBVENTIONNE = 'subventionne',
}

export enum StatutPaiementDistribution {
  NON_APPLICABLE = 'non_applicable',
  EN_ATTENTE = 'en_attente',
  PAYE = 'paye',
}

export enum StatutSynchronisationDolibarr {
  EN_ATTENTE = 'en_attente',
  SYNCHRONISEE = 'synchronisee',
  NON_APPLICABLE = 'non_applicable',
}

@Entity('distributions')
@Check(
  'CHK_distribution_integrite_canal_paiement',
  `("canal" = 'gratuit' AND "statut_paiement" = 'non_applicable') OR ("canal" = 'subventionne' AND "prix" IS NOT NULL AND "prix" >= 0 AND "statut_paiement" IN ('en_attente', 'paye'))`,
)
@Check(
  'CHK_distributions_coordonnees',
  `("latitude" IS NULL AND "longitude" IS NULL) OR ("latitude" IS NOT NULL AND "longitude" IS NOT NULL AND "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)`,
)
@Index('IDX_distributions_region_commune_district', ['region', 'commune', 'district'])
export class Distribution {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'enum', enum: CanalDistribution, enumName: 'canal_distribution_enum' })
  canal!: CanalDistribution;

  @Column({ type: 'uuid' })
  produit_id!: string;

  @OneToOne(() => Produit, (produit) => produit.distribution, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'produit_id' })
  produit!: Produit;

  @Column({ type: 'uuid', nullable: true })
  menage_id?: string | null;

  @ManyToOne(() => Beneficiaire, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'menage_id' })
  menage?: Beneficiaire | null;

  @Column({ type: 'varchar', length: 255 })
  beneficiaire!: string;

  @Column({ type: 'varchar', length: 150 })
  nom_beneficiaire!: string;

  @Column({ type: 'varchar', length: 150 })
  prenom_beneficiaire!: string;

  @Column({ type: 'varchar', length: 120 })
  piece_identite!: string;

  @Column({ type: 'varchar', length: 255 })
  nom_projet!: string;

  @Column({ type: 'varchar', length: 150 })
  type_projet!: string;

  @Column({ type: 'varchar', length: 255 })
  responsable_financement!: string;

  @Column({ type: 'varchar', length: 255 })
  responsable_distributeur!: string;

  @Index('IDX_distributions_region')
  @Column({ type: 'varchar', length: 150 })
  region!: string;

  @Column({ type: 'varchar', length: 150 })
  commune!: string;

  @Column({ type: 'varchar', length: 150 })
  district!: string;

  @Column({ type: 'varchar', length: 255 })
  localite!: string;

  @Column({ type: 'double precision', nullable: true })
  prix!: number | null;

  @Column({
    type: 'enum',
    enum: StatutPaiementDistribution,
    enumName: 'statut_paiement_distribution_enum',
    default: StatutPaiementDistribution.NON_APPLICABLE,
  })
  statut_paiement!: StatutPaiementDistribution;

  @Column({ type: 'double precision', nullable: true })
  latitude!: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude!: number | null;

  @Column({ type: 'text', nullable: true })
  facture_paiement_url?: string | null;

  @Column({ type: 'double precision', nullable: true })
  precision_gps?: number | null;

  @Column({ type: 'timestamptz' })
  date_capture_appareil!: Date;

  @Index('IDX_distributions_date_distribution_column')
  @Column({ type: 'timestamptz' })
  date_distribution!: Date;

  @Column({ type: 'varchar', length: 20, default: StatutSynchronisationDolibarr.EN_ATTENTE })
  dolibarr_sync_status!: StatutSynchronisationDolibarr;

  @Column({ type: 'text', nullable: true })
  dolibarr_sync_error!: string | null;

  @OneToMany(() => PiecePreuve, (piece) => piece.distribution)
  piecesPreuve?: PiecePreuve[];

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;
}
