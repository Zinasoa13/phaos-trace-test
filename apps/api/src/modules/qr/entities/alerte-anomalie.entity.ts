import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum GraviteAlerte {
  FAIBLE = 'faible',
  MOYENNE = 'moyenne',
  GRAVE = 'grave',
}

export enum CouleurAlerte {
  VERT = 'vert',
  ORANGE = 'orange',
  JAUNE = 'jaune',
  ROUGE = 'rouge',
}

export enum StatutAlerte {
  OUVERTE = 'ouverte',
  EN_COURS = 'en_cours',
  RESOLUE = 'resolue',
  TRAITEE = 'TRAITEE',
}

export enum TypeAnomalie {
  DOUBLON_QR = 'DOUBLON_QR',
  DOUBLON_QR_CODE = 'DOUBLON_QR_CODE',
  QR_CODE_INCONNU = 'QR_CODE_INCONNU',
  LOT_INSUFFISANT = 'LOT_INSUFFISANT',
  STOCK_NEGATIF = 'STOCK_NEGATIF',
  MANQUE_PREUVE_FACTURE = 'MANQUE_PREUVE_FACTURE',
  COLLISION_PRODUIT = 'COLLISION_PRODUIT',
  CORRUPTED_PAYLOAD = 'CORRUPTED_PAYLOAD',
  UNAUTHORIZED_ACTIVATION = 'UNAUTHORIZED_ACTIVATION',
}

/**
 * Entité AlerteAnomalie (Tâche 4.2).
 *
 * Registre des alertes et anomalies détectées sur les QR codes et produits PHAOS.
 */
@Entity('alertes_anomalies')
export class AlerteAnomalie {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'varchar', length: 100 })
  type_anomalie!: string;

  @Column({
    type: 'enum',
    enum: GraviteAlerte,
    enumName: 'gravite_alerte_enum',
    default: GraviteAlerte.GRAVE,
  })
  gravite!: GraviteAlerte;

  @Index('IDX_alertes_anomalies_niveau_gravite')
  @Column({ type: 'varchar', length: 20, default: 'CRITIQUE' })
  niveau_gravite!: 'CRITIQUE' | 'ELEVEE' | 'MOYENNE';

  @Index()
  @Column({
    type: 'enum',
    enum: CouleurAlerte,
    enumName: 'couleur_alerte_enum',
    default: CouleurAlerte.ROUGE,
  })
  couleur!: CouleurAlerte;

  @Index()
  @Column({
    type: 'enum',
    enum: StatutAlerte,
    enumName: 'statut_alerte_enum',
    default: StatutAlerte.OUVERTE,
  })
  statut!: StatutAlerte;

  @Column({ type: 'text' })
  description!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  date_detection!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  date_resolution?: Date;

  @Column({ type: 'timestamptz', nullable: true })
  traitee_le?: Date | null;
  @Column({ type: 'uuid', nullable: true })
  code_qr_id?: string;

  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  numero_serie?: string;

  @Column({ type: 'uuid', nullable: true })
  produit_id?: string;

  /** Mouvement métier à l'origine de l'anomalie (vente, distribution, retour, rebut). */
  @Index('IDX_alertes_anomalies_mouvement_id')
  @Column({ type: 'uuid', nullable: true })
  mouvement_id?: string | null;

  @Index('IDX_alertes_anomalies_mouvement_type')
  @Column({ type: 'varchar', length: 50, nullable: true })
  mouvement_type?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;
}
