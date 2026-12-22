import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToMany,
  OneToOne,
  Index,
} from 'typeorm';
import {
  OrganizationType,
} from '../../../common/enums';
import { CompanyProfile } from './company-profile.entity';
import { MinistryProfile } from './ministry-profile.entity';
import { DonorProfile } from './donor-profile.entity';
import { User } from '../../identity/users/entities/user.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 150, unique: true })
  name!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50, unique: true })
  code!: string;

  @Index()
  @Column({ type: 'enum', enum: OrganizationType })
  type!: OrganizationType;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone?: string;

  /** Siège social de l'entreprise (alias : `siege_social`). */
  @Column({ type: 'text', nullable: true })
  address?: string;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'forme_juridique' })
  formeJuridique?: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'activite' })
  activite?: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'responsable_nom' })
  responsableNom?: string;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'contact_responsable' })
  contactResponsable?: string;

  /** Identifiant du tiers Dolibarr (`/thirdparties`) associé à l'entreprise. */
  @Index('IDX_organizations_dolibarr_tiers_id')
  @Column({ type: 'varchar', length: 100, nullable: true, name: 'dolibarr_tiers_id' })
  dolibarrTiersId?: string;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @OneToMany(() => User, (user) => user.organization)
  users!: User[];

  @OneToMany(() => Subscription, (sub) => sub.organization)
  subscriptions!: Subscription[];

  @OneToOne(() => CompanyProfile, (profile) => profile.organization, { cascade: true })
  companyProfile?: CompanyProfile;

  @OneToOne(() => MinistryProfile, (profile) => profile.organization, { cascade: true })
  ministryProfile?: MinistryProfile;

  @OneToOne(() => DonorProfile, (profile) => profile.organization, { cascade: true })
  donorProfile?: DonorProfile;

  // ─── Champs calculés (non persistés) exposés par l'API ────────────────
  // La relation compte institutionnel ↔ projets est portée par les colonnes
  // `projets.ministere_id` / `projets.bailleur_id` : aucun schéma supplémentaire
  // n'est nécessaire.

  /** Identifiants des projets portés par ce ministère ou ce bailleur. */
  projet_ids?: string[];

  /** Union des régions couvertes par les projets portés. */
  regions?: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt?: Date;

  // Accesseurs français (compatibilité diagramme de classe / fiche Entreprise)
  get nom(): string {
    return this.name;
  }
  set nom(value: string) {
    this.name = value;
  }

  get forme_juridique(): string | undefined {
    return this.formeJuridique;
  }
  set forme_juridique(value: string | undefined) {
    this.formeJuridique = value;
  }

  get siege_social(): string | undefined {
    return this.address;
  }
  set siege_social(value: string | undefined) {
    this.address = value;
  }

  get responsable_nom(): string | undefined {
    return this.responsableNom;
  }
  set responsable_nom(value: string | undefined) {
    this.responsableNom = value;
  }

  get contact_responsable(): string | undefined {
    return this.contactResponsable;
  }
  set contact_responsable(value: string | undefined) {
    this.contactResponsable = value;
  }

  get dolibarr_tiers_id(): string | undefined {
    return this.dolibarrTiersId;
  }
  set dolibarr_tiers_id(value: string | undefined) {
    this.dolibarrTiersId = value;
  }
}
