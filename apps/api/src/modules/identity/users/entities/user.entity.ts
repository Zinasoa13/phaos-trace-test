import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import {
  AgentType,
} from '../../../../common/enums';
import { Role } from '../../roles/entities/role.entity';
import { Organization } from '../../../organizations/entities/organization.entity';
import { UserSession } from '../../sessions/entities/user-session.entity';
import { AuditLog } from '../../../audit/entities/audit-log.entity';
import { Abonnement } from '../../../abonnements/entities/abonnement.entity';
import { Entrepot } from '../../../entrepots/entities/entrepot.entity';

export enum RoleUtilisateur {
  SUPERADMIN = 'SUPERADMIN',
  RESPONSABLE_ENTREPRISE = 'RESPONSABLE_ENTREPRISE',
  RESPONSABLE_PRODUIT = 'RESPONSABLE_PRODUIT',
  AGENT_TERRAIN = 'AGENT_TERRAIN',
  REVENDEUR = 'REVENDEUR',
  MINISTERE = 'MINISTERE',
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 50, unique: true })
  username!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 255 })
  passwordHash!: string;

  @Column({ type: 'varchar', length: 100 })
  firstName!: string;

  @Column({ type: 'varchar', length: 100 })
  lastName!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phoneNumber?: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 30, unique: true, nullable: true })
  telephone?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  code_pin_hash?: string | null;

  /** Adresse du responsable (le siège social de l'entreprise lors d'une création couplée). */
  @Column({ type: 'text', nullable: true })
  address?: string;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'sub_role' })
  subRole?: string;

  @Index('IDX_users_dolibarr_tiers_id')
  @Column({ type: 'varchar', length: 100, nullable: true, name: 'dolibarr_tiers_id' })
  dolibarrTiersId?: string | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'boolean', default: false })
  isSuspended!: boolean;

  /**
   * Indique que l'utilisateur doit définir un nouveau mot de passe.
   * Vaut `true` à la création par le Superadmin et passe à `false` après
   * un changement depuis le profil.
   */
  @Column({ type: 'boolean', default: true, name: 'doit_changer_mot_de_passe' })
  doitChangerMotDePasse!: boolean;

  @Column({ type: 'enum', enum: AgentType, nullable: true })
  agentType?: AgentType;

  @Index()
  @Column({ type: 'uuid' })
  roleId!: string;

  @ManyToOne(() => Role, (role) => role.users, { eager: false })
  @JoinColumn({ name: 'roleId' })
  role!: Role;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  organizationId?: string;

  @ManyToOne(() => Organization, (org) => org.users, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'organizationId' })
  organization?: Organization;

  @Index('IDX_users_entrepot_id')
  @Column({ type: 'uuid', nullable: true, name: 'entrepot_id' })
  entrepotId?: string | null;

  @ManyToOne(() => Entrepot, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'entrepot_id' })
  entrepot?: Entrepot | null;

  @OneToOne(() => Abonnement, (abonnement) => abonnement.utilisateur, {
    nullable: true,
  })
  abonnement?: Abonnement;

  @OneToMany(() => UserSession, (session) => session.user)
  sessions!: UserSession[];

  @OneToMany(() => AuditLog, (audit) => audit.user)
  auditLogs!: AuditLog[];

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt?: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt?: Date;

  // ─── Champs calculés (non persistés) pour les comptes institutionnels ──
  /** Projets portés par l'organisation du compte Ministère. */
  projet_ids?: string[];

  /** Union des régions des projets sélectionnés. */
  regions?: string[];

  // Accesseurs français (compatibilité diagramme de classe et Tâche 1.1)
  get nom(): string {
    return this.lastName;
  }
  set nom(value: string) {
    this.lastName = value;
  }

  get contact(): string | undefined {
    return this.phoneNumber;
  }
  set contact(value: string | undefined) {
    this.phoneNumber = value;
  }

  get adresse(): string | undefined {
    return this.address;
  }
  set adresse(value: string | undefined) {
    this.address = value;
  }

  get id_entreprise(): string | undefined {
    return this.organizationId;
  }
  set id_entreprise(value: string | undefined) {
    this.organizationId = value;
  }

  get nom_entreprise(): string | undefined {
    return this.organization?.name;
  }

  get nom_utilisateur(): string {
    return this.username;
  }
  set nom_utilisateur(value: string) {
    this.username = value;
  }

  get mot_de_passe_hash(): string {
    return this.passwordHash;
  }
  set mot_de_passe_hash(value: string) {
    this.passwordHash = value;
  }

  get sous_role(): string | undefined {
    return this.subRole;
  }
  set sous_role(value: string | undefined) {
    this.subRole = value;
  }

  get dolibarr_tiers_id(): string | null | undefined {
    return this.dolibarrTiersId;
  }
  set dolibarr_tiers_id(value: string | null | undefined) {
    this.dolibarrTiersId = value;
  }

  get est_actif(): boolean {
    return this.isActive;
  }
  set est_actif(value: boolean) {
    this.isActive = value;
  }

  get doit_changer_mot_de_passe(): boolean {
    return this.doitChangerMotDePasse;
  }
  set doit_changer_mot_de_passe(value: boolean) {
    this.doitChangerMotDePasse = value;
  }

  get date_creation(): Date {
    return this.createdAt;
  }
  set date_creation(value: Date) {
    this.createdAt = value;
  }
}

export { User as Utilisateur };