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
import { Produit } from '../../products/entities/produit.entity';
import { User } from '../../identity/users/entities/user.entity';
import { Beneficiaire } from '../../beneficiaires/entities/beneficiaire.entity';
import { Vente } from '../../ventes/entities/vente.entity';

export enum CategorieSuiviUsage {
  UTILISATION = 'utilisation',
  INCIDENT = 'incident',
}

/** À qui appartient le foyer suivi. */
export enum TypeBeneficiaireSuivi {
  /** Ménage bénéficiaire (vente agent terrain ou distribution). */
  MENAGE = 'MENAGE',
  /** Acheteur simple (vente finale par revendeur). */
  ACHETEUR = 'ACHETEUR',
}

export enum DetailUtilisationSAV {
  MAUVAISES_PRATIQUES = 'mauvaises_pratiques',
  JAMAIS_UTILISE = 'jamais_utilise',
  UTILISE_REGULIEREMENT_PARTIELLEMENT = 'utilise_regulierement_partiellement',
}

export enum DetailIncidentSAV {
  CASSE = 'casse',
  DEFAUT_FABRICATION = 'defaut_fabrication',
  INADAPTATION_MARMITES_LOCALES = 'inadaptation_marmites_locales',
  POIGNEE_DESSERREE = 'poignee_desserree',
  ALLUMAGE_DIFFICILE = 'allumage_difficile',
}

@Entity('suivi_usage_sav')
export class SuiviUsageSAV {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('IDX_suivi_usage_sav_produit_id')
  @Column({ type: 'uuid' })
  produit_id!: string;

  @ManyToOne(() => Produit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'produit_id' })
  produit?: Produit;

  @Index('IDX_suivi_usage_sav_agent_id')
  @Column({ type: 'uuid' })
  agent_id!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'agent_id' })
  agent?: User;

  @Column({ type: 'varchar', length: 20, default: TypeBeneficiaireSuivi.MENAGE })
  type_beneficiaire!: TypeBeneficiaireSuivi;

  /** Ménage suivi (type MENAGE). */
  @Index('IDX_suivi_usage_sav_menage_id')
  @Column({ type: 'uuid', nullable: true })
  menage_id?: string | null;

  @ManyToOne(() => Beneficiaire, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'menage_id' })
  menage?: Beneficiaire | null;

  /** Vente finale par revendeur de l'acheteur suivi (type ACHETEUR). */
  @Index('IDX_suivi_usage_sav_vente_id')
  @Column({ type: 'uuid', nullable: true })
  vente_id?: string | null;

  @ManyToOne(() => Vente, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'vente_id' })
  vente?: Vente | null;

  /** Identifiant affiché (ménage : id / code ; acheteur : id de la vente). */
  @Index('IDX_suivi_usage_sav_id_menage')
  @Column({ type: 'varchar', length: 120 })
  id_menage!: string;

  @Column({ type: 'varchar', length: 255 })
  nom_menage!: string;

  @Column({ type: 'boolean', default: false })
  sensibilisation_realisee!: boolean;

  @Column({
    type: 'enum',
    enum: CategorieSuiviUsage,
    enumName: 'categorie_suivi_usage_enum',
  })
  categorie_suivi!: CategorieSuiviUsage;

  @Column({
    type: 'enum',
    enum: DetailUtilisationSAV,
    enumName: 'detail_utilisation_sav_enum',
    nullable: true,
  })
  detail_utilisation?: DetailUtilisationSAV | null;

  @Column({
    type: 'enum',
    enum: DetailIncidentSAV,
    enumName: 'detail_incident_sav_enum',
    nullable: true,
  })
  detail_incident?: DetailIncidentSAV | null;

  @Column({ type: 'integer' })
  satisfaction_etoiles!: number;

  @Column({ type: 'double precision' })
  latitude!: number;

  @Column({ type: 'double precision' })
  longitude!: number;

  @Index('IDX_suivi_usage_sav_date_suivi')
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  date_suivi!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;
}
