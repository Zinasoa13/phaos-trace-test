import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type GraviteAlerte = 'faible' | 'moyenne' | 'grave';
export type CouleurAlerte = 'vert' | 'jaune' | 'orange' | 'rouge';
export type StatutAlerte = 'ouverte' | 'en_cours' | 'resolue';

export enum TypeAnomalie {
  INCIDENT_SUIVI_USAGE = 'INCIDENT_SUIVI_USAGE',
}

@Entity('alertes')
export class Alerte {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'varchar', length: 120 })
  type_anomalie!: string;

  @Index()
  @Column({ type: 'varchar', length: 30, default: 'moyenne' })
  gravite!: GraviteAlerte;

  @Index('IDX_alertes_niveau_gravite')
  @Column({ type: 'varchar', length: 20, default: 'MOYENNE' })
  niveau_gravite!: 'CRITIQUE' | 'ELEVEE' | 'MOYENNE';

  @Index()
  @Column({ type: 'varchar', length: 20, default: 'orange' })
  couleur!: CouleurAlerte;

  @Index()
  @Column({ type: 'varchar', length: 30, default: 'ouverte' })
  statut!: StatutAlerte;

  @Column({ type: 'text' })
  description!: string;

  @Index()
  @Column({ type: 'boolean', default: false })
  notification_superadmin_envoyee!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  date_notification_superadmin?: Date;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  code_qr_id?: string;

  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  numero_serie?: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  produit_id?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, unknown>;

  @CreateDateColumn({ type: 'timestamptz' })
  date_detection!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  date_resolution?: Date;

  /**
   * Marque l'alerte comme notifiée en priorité au Superadmin.
   */
  emettreNotificationPrioritaireSuperadmin(dateNotification: Date = new Date()): void {
    this.notification_superadmin_envoyee = true;
    this.date_notification_superadmin = dateNotification;
  }

  /**
   * Clôture l'alerte suite à une régularisation arbitrée par le Superadmin
   * et consigne la date et le procès-verbal / commentaire de traitement.
   */
  marquerCommeTraite(params?: {
    procesVerbal?: string;
    traitePar?: string;
    dateResolution?: Date;
  }): void {
    this.statut = 'resolue';
    this.date_resolution = params?.dateResolution ?? new Date();
    this.metadata = {
      ...(this.metadata ?? {}),
      statutArbitrage: 'REGULARISE',
      procesVerbalRegularisation: params?.procesVerbal,
      traitePar: params?.traitePar,
      dateTraitement: this.date_resolution.toISOString(),
    };
  }

  /**
   * Clôture ou fait évoluer le statut de l'alerte.
   */
  mettreAJourStatut(prochainStatut: StatutAlerte, dateResolution?: Date): void {
    this.statut = prochainStatut;
    if (prochainStatut === 'resolue') {
      this.date_resolution = dateResolution ?? new Date();
    } else {
      this.date_resolution = undefined;
    }
  }
}

export { Alerte as AlerteAnomalie };