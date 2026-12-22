import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Produit } from '../../products/entities/produit.entity';
import { User } from '../../identity/users/entities/user.entity';
import { Entrepot } from '../../entrepots/entities/entrepot.entity';
import { Beneficiaire } from '../../beneficiaires/entities/beneficiaire.entity';
import { Vente } from '../../ventes/entities/vente.entity';

/**
 * Remplacement SAV : le foyer d'un ménage (ou d'un acheteur) ENREGISTRÉ AU
 * REBUT est remplacé par un produit neuf pris en stock. Règle métier : seul un
 * produit mis au rebut peut être remplacé, une seule fois. Le lien entre
 * l'ancien et le nouveau produit est conservé ici.
 */
@Entity('remplacements')
export class Remplacement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Produit retiré du foyer. */
  @Index('IDX_remplacements_ancien_produit_id')
  @Column({ type: 'uuid' })
  ancien_produit_id!: string;

  @ManyToOne(() => Produit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ancien_produit_id' })
  ancienProduit?: Produit;

  /** Produit neuf remis au foyer. */
  @Index('IDX_remplacements_nouveau_produit_id')
  @Column({ type: 'uuid' })
  nouveau_produit_id!: string;

  @ManyToOne(() => Produit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nouveau_produit_id' })
  nouveauProduit?: Produit;

  /** Ménage équipé (distribution ou vente agent). */
  @Index('IDX_remplacements_menage_id')
  @Column({ type: 'uuid', nullable: true })
  menage_id?: string | null;

  @ManyToOne(() => Beneficiaire, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'menage_id' })
  menage?: Beneficiaire | null;

  /** Vente finale de l'acheteur équipé (vente finale par revendeur). */
  @Index('IDX_remplacements_vente_id')
  @Column({ type: 'uuid', nullable: true })
  vente_id?: string | null;

  @ManyToOne(() => Vente, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'vente_id' })
  vente?: Vente | null;

  @Column({ type: 'uuid' })
  agent_id!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'agent_id' })
  agent?: User;

  /** Entrepôt d'où sort le produit neuf. */
  @Column({ type: 'uuid' })
  entrepot_id!: string;

  @ManyToOne(() => Entrepot, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'entrepot_id' })
  entrepot?: Entrepot;

  /** Garantie de l'ancien produit appréciée à la date de son rebut. */
  @Column({ type: 'boolean' })
  sous_garantie!: boolean;

  /** Prix facturé, renseigné uniquement si l'ancien produit était hors garantie. */
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value?: number | null) => value,
      from: (value?: string | number | null) =>
        value !== null && value !== undefined ? Number(value) : null,
    },
  })
  prix?: number | null;

  /** Prix indicatif du modèle remplacé, pour mémoire. */
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value?: number | null) => value,
      from: (value?: string | number | null) =>
        value !== null && value !== undefined ? Number(value) : null,
    },
  })
  prix_indicatif?: number | null;

  @Column({ type: 'text' })
  motif!: string;

  @Column({ type: 'double precision' })
  latitude!: number;

  @Column({ type: 'double precision' })
  longitude!: number;

  @Column({ type: 'varchar', length: 150, nullable: true })
  region?: string | null;

  @Index('IDX_remplacements_date_remplacement')
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  date_remplacement!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;
}
