import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
  Index,
  BeforeInsert,
} from 'typeorm';
import { User } from '../../identity/users/entities/user.entity';
import {
  StatutAbonnement,
  DUREE_ABONNEMENT_JOURS,
  MS_PAR_JOUR,
  calculerDateExpirationAbonnement,
  calculerPourcentageRestantAbonnement,
  estAbonnementActifEtValide,
} from '../enums/statut-abonnement.enum';

export { StatutAbonnement, DUREE_ABONNEMENT_JOURS, MS_PAR_JOUR };

@Entity('abonnements')
export class Abonnement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('IDX_abonnements_utilisateur_id', { unique: true })
  @Column({ type: 'uuid', name: 'utilisateur_id', unique: true })
  utilisateur_id!: string;

  @OneToOne(() => User, (user) => user.abonnement, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'utilisateur_id' })
  utilisateur!: User;

  @Index('IDX_abonnements_statut')
  @Column({
    type: 'enum',
    enum: StatutAbonnement,
    enumName: 'statut_abonnement_enum',
    default: StatutAbonnement.ACTIF,
  })
  statut!: StatutAbonnement;

  @Column({ type: 'timestamptz', name: 'date_debut' })
  date_debut!: Date;

  @Column({ type: 'timestamptz', name: 'date_expiration' })
  date_expiration!: Date;

  @Column({
    type: 'float',
    name: 'pourcentage_restant',
    default: 100,
    transformer: {
      to: (value?: number) => value,
      from: (value?: number | string | null) =>
        value !== null && value !== undefined ? Number(value) : 0,
    },
  })
  pourcentage_restant!: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'date_creation' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'date_mise_a_jour' })
  date_mise_a_jour!: Date;

  /**
   * Garantit l'initialisation automatique de date_debut, date_expiration (+30 jours)
   * et pourcentage_restant avant l'insertion en base si non renseignés.
   */
  @BeforeInsert()
  initialiserCycleAvantInsertion(): void {
    if (!this.date_debut) {
      this.date_debut = new Date();
    }
    if (!this.date_expiration) {
      this.date_expiration = Abonnement.calculerDateExpiration30Jours(this.date_debut);
    }
    if (this.pourcentage_restant === undefined || this.pourcentage_restant === null) {
      this.pourcentage_restant = this.calculerPourcentageRestant(this.date_debut);
    }
  }

  /**
   * Calcule la date d'expiration à partir de date_debut + 30 jours (cycle fixe d'un mois de 30 jours).
   */
  static calculerDateExpiration30Jours(
    dateDebut: Date,
    dureeJours: number = DUREE_ABONNEMENT_JOURS,
  ): Date {
    return calculerDateExpirationAbonnement(dateDebut, dureeJours);
  }

  /**
   * Calcule le pourcentage de temps restant (entre 0 et 100, arrondi à 2 décimales).
   */
  calculerPourcentageRestant(referenceDate: Date = new Date()): number {
    return calculerPourcentageRestantAbonnement(
      this.date_debut,
      this.date_expiration,
      referenceDate,
    );
  }

  /**
   * Met à jour `pourcentage_restant` et passe automatiquement à `EXPIRE`
   * si la date d'expiration est dépassée alors que l'abonnement est `ACTIF`.
   */
  actualiserEtatEtPourcentage(referenceDate: Date = new Date()): void {
    this.pourcentage_restant = this.calculerPourcentageRestant(referenceDate);

    if (
      this.statut === StatutAbonnement.ACTIF &&
      referenceDate.getTime() >= new Date(this.date_expiration).getTime()
    ) {
      this.statut = StatutAbonnement.EXPIREE;
      this.pourcentage_restant = 0;
    }
  }

  /**
   * Initialise ou renouvelle un abonnement pour un cycle de 30 jours.
   */
  activerCycle30Jours(
    dateDebut: Date = new Date(),
    dureeJours: number = DUREE_ABONNEMENT_JOURS,
  ): void {
    const debut = new Date(dateDebut.getTime());
    this.date_debut = debut;
    this.date_expiration = Abonnement.calculerDateExpiration30Jours(debut, dureeJours);
    this.statut = StatutAbonnement.ACTIF;
    this.pourcentage_restant = this.calculerPourcentageRestant(debut);
  }

  suspendre(): void {
    this.statut = StatutAbonnement.SUSPENDU;
    this.pourcentage_restant = this.calculerPourcentageRestant();
  }

  marquerExpire(): void {
    this.statut = StatutAbonnement.EXPIREE;
    this.pourcentage_restant = 0;
  }

  estActifEtValide(referenceDate: Date = new Date()): boolean {
    return estAbonnementActifEtValide(
      this.statut,
      this.date_expiration,
      referenceDate,
    );
  }

  // Accesseurs de commodité
  get utilisateurId(): string {
    return this.utilisateur_id;
  }
  set utilisateurId(value: string) {
    this.utilisateur_id = value;
  }

  get dateDebut(): Date {
    return this.date_debut;
  }
  set dateDebut(value: Date) {
    this.date_debut = value;
  }

  get dateExpiration(): Date {
    return this.date_expiration;
  }
  set dateExpiration(value: Date) {
    this.date_expiration = value;
  }

  get pourcentageRestant(): number {
    return this.pourcentage_restant;
  }
  set pourcentageRestant(value: number) {
    this.pourcentage_restant = value;
  }
}