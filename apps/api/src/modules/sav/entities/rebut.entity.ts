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
import { Produit } from '../../products/entities/produit.entity';
import { User } from '../../identity/users/entities/user.entity';
import { Entrepot } from '../../entrepots/entities/entrepot.entity';
import { PiecePreuve } from '../../proofs/entities/piece-preuve.entity';

@Entity('rebuts')
export class Rebut {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('IDX_rebuts_produit_id')
  @Column({ type: 'uuid' })
  produit_id!: string;

  @ManyToOne(() => Produit, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'produit_id' })
  produit?: Produit;

  @Index('IDX_rebuts_agent_id')
  @Column({ type: 'uuid' })
  agent_id!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'agent_id' })
  agent?: User;

  @Index('IDX_rebuts_entrepot_id')
  @Column({ type: 'uuid' })
  entrepot_id!: string;

  @ManyToOne(() => Entrepot, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'entrepot_id' })
  entrepot?: Entrepot;

  @Column({ type: 'text' })
  motif!: string;

  @Column({ type: 'double precision' })
  latitude!: number;

  @Column({ type: 'double precision' })
  longitude!: number;

  @Column({ type: 'varchar', length: 150, nullable: true })
  region?: string | null;

  @Index('IDX_rebuts_date_rebut')
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  date_rebut!: Date;

  @OneToMany(() => PiecePreuve, (pp) => pp.rebut)
  piecesPreuve?: PiecePreuve[];

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;
}
