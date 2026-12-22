import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Produit } from '../../products/entities/produit.entity';

export enum StatutCodeQr {
  NON_ATTRIBUE = 'non-attribue',
  ACTIVE = 'active',
  BLOQUE = 'bloque',
  DISTRIBUE = 'distribue',
}

@Entity('codes_qr')
export class CodeQR {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 500 })
  url_image!: string;

  @Column({
    type: 'enum',
    enum: StatutCodeQr,
    enumName: 'statut_code_qr_enum',
    default: StatutCodeQr.NON_ATTRIBUE,
  })
  statut!: StatutCodeQr;

  @CreateDateColumn({ type: 'timestamptz' })
  date_generation!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  date_activation?: Date;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  produit_id?: string;

  @OneToOne(() => Produit, (produit) => produit.codeQr, {
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'produit_id' })
  produit?: Produit;

  get urlImage(): string {
    return this.url_image;
  }
  set urlImage(value: string) {
    this.url_image = value;
  }

  get dateGeneration(): Date {
    return this.date_generation;
  }
  set dateGeneration(value: Date) {
    this.date_generation = value;
  }

  get dateActivation(): Date | undefined {
    return this.date_activation;
  }
  set dateActivation(value: Date | undefined) {
    this.date_activation = value;
  }

  get produitId(): string | undefined {
    return this.produit_id;
  }
  set produitId(value: string | undefined) {
    this.produit_id = value;
  }

  estActivable(): boolean {
    return this.statut === StatutCodeQr.NON_ATTRIBUE;
  }

  estActive(): boolean {
    return this.statut === StatutCodeQr.ACTIVE;
  }

  estBloque(): boolean {
    return this.statut === StatutCodeQr.BLOQUE;
  }
}