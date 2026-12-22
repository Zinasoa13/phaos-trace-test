import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Niveau d'une notification, qui pilote son code couleur côté interface :
 *  - critique   → rouge  (action immédiate requise)
 *  - importante → orange (à traiter rapidement)
 *  - info       → bleu   (information)
 *  - succes     → vert   (confirmation d'un événement positif)
 */
export type NiveauNotification = 'critique' | 'importante' | 'info' | 'succes';

export const NIVEAUX_NOTIFICATION: readonly NiveauNotification[] = [
  'critique',
  'importante',
  'info',
  'succes',
];

/**
 * Notification adressée à un utilisateur précis.
 *
 * Une notification « de rôle » ou « d'organisation » est éclatée en une ligne
 * par destinataire, ce qui permet à chacun de la lire ou de l'effacer
 * indépendamment. `cle_dedup` empêche qu'une tâche planifiée renvoie deux fois
 * la même notification au même destinataire.
 */
@Entity('notifications')
@Index('IDX_notifications_destinataire_date', ['destinataire_id', 'date_creation'])
@Index('UQ_notifications_destinataire_cle', ['destinataire_id', 'cle_dedup'], {
  unique: true,
  where: '"cle_dedup" IS NOT NULL',
})
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  destinataire_id!: string;

  @Column({ type: 'varchar', length: 80 })
  type!: string;

  @Column({ type: 'varchar', length: 20 })
  niveau!: NiveauNotification;

  @Column({ type: 'varchar', length: 160 })
  titre!: string;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  lien!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, any> | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  cle_dedup!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lue_le!: Date | null;

  /**
   * Effacement logique (« tout effacer ») : la ligne est conservée pour que sa
   * clé de déduplication empêche les tâches planifiées de la recréer.
   */
  @Column({ type: 'timestamptz', nullable: true })
  effacee_le!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;
}
