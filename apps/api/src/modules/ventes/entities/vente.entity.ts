import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../identity/users/entities/user.entity';
import { Beneficiaire } from '../../beneficiaires/entities/beneficiaire.entity';
import { PiecePreuve } from '../../proofs/entities/piece-preuve.entity';
import { VenteProduit } from './vente-produit.entity';

export enum TypeVente {
  VENTE_REVENDEUR = 'VENTE_REVENDEUR',
  VENTE_MENAGE_AGENT = 'VENTE_MENAGE_AGENT',
  VENTE_MENAGE_REVENDEUR = 'VENTE_MENAGE_REVENDEUR',
}

export enum MoyenPaiementVente {
  ESPECES = 'ESPECES',
  ARGENT_MOBILE = 'ARGENT_MOBILE',
  VIREMENT = 'VIREMENT',
  AUTRE = 'AUTRE',
}

export enum StatutPaiementVente {
  PAYE = 'paye',
}

@Entity('ventes')
export class Vente {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({
    type: 'enum',
    enum: TypeVente,
    enumName: 'type_vente_enum',
  })
  type_vente!: TypeVente;

  @Index()
  @Column({ type: 'uuid' })
  vendeur_agent_id!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'vendeur_agent_id' })
  vendeurAgent?: User;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  revendeur_cree_id?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'revendeur_cree_id' })
  revendeurCree?: User | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  menage_id?: string | null;

  @ManyToOne(() => Beneficiaire, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'menage_id' })
  menage?: Beneficiaire | null;

  @Index()
  @Column({ type: 'varchar', length: 255, nullable: true })
  qr_code_foyer?: string | null;

  @Column({ type: 'varchar', length: 255 })
  nom_acheteur!: string;

  @Index()
  @Column({ type: 'varchar', length: 50 })
  telephone_acheteur!: string;

  @Column({ type: 'text' })
  adresse_village_fokontany!: string;

  @Column({ type: 'integer', nullable: true })
  taille_menage?: number | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  prix_unitaire!: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montant_total!: string;

  @Column({
    type: 'enum',
    enum: MoyenPaiementVente,
    enumName: 'moyen_paiement_vente_enum',
    default: MoyenPaiementVente.ESPECES,
  })
  moyen_paiement!: MoyenPaiementVente;

  @Column({
    type: 'enum',
    enum: StatutPaiementVente,
    enumName: 'statut_paiement_vente_enum',
    default: StatutPaiementVente.PAYE,
  })
  statut_paiement!: StatutPaiementVente;

  @Column({ type: 'double precision' })
  latitude!: number;

  @Column({ type: 'double precision' })
  longitude!: number;

  @Index('IDX_ventes_region')
  @Column({ type: 'varchar', length: 150, nullable: true })
  region?: string | null;

  @Column({ type: 'text', nullable: true })
  facture_paiement_url?: string | null;

  @Index()
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  date_vente!: Date;

  @OneToMany(() => VenteProduit, (vp) => vp.vente)
  produits?: VenteProduit[];

  @OneToMany(() => PiecePreuve, (pp) => pp.vente)
  piecesPreuve?: PiecePreuve[];

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;
}
