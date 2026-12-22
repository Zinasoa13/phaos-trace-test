import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Vente } from './vente.entity';
import { Produit } from '../../products/entities/produit.entity';
import { CodeQR } from '../../qr/entities/code-qr.entity';

@Entity('vente_produits')
@Index(['vente_id', 'produit_id'], { unique: true })
export class VenteProduit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'uuid' })
  vente_id!: string;

  @ManyToOne(() => Vente, (vente) => vente.produits, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vente_id' })
  vente?: Vente;

  @Index()
  @Column({ type: 'uuid' })
  produit_id!: string;

  @ManyToOne(() => Produit, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'produit_id' })
  produit?: Produit;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  code_qr_id?: string | null;

  @ManyToOne(() => CodeQR, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'code_qr_id' })
  codeQr?: CodeQR | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  numero_serie?: string | null;

  @Column({ type: 'integer', default: 1 })
  quantite!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  prix_unitaire?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;
}
