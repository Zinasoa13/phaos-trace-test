import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Produit } from './produit.entity';

@Entity('lots_produit')
export class LotProduit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100, unique: true })
  code_lot!: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  id_entreprise_ref?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  signature_caracteristiques?: string;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  // Relation 1 -> * vers Produit
  @OneToMany(() => Produit, (produit) => produit.lotProduit)
  produits!: Produit[];

  // Alias / Accesseurs de commodité
  get codeLot(): string {
    return this.code_lot;
  }
  set codeLot(value: string) {
    this.code_lot = value;
  }

  get idEntrepriseRef(): string | undefined {
    return this.id_entreprise_ref;
  }
  set idEntrepriseRef(value: string | undefined) {
    this.id_entreprise_ref = value;
  }

  get signatureCaracteristiques(): string | undefined {
    return this.signature_caracteristiques;
  }
  set signatureCaracteristiques(value: string | undefined) {
    this.signature_caracteristiques = value;
  }

  get dateCreation(): Date {
    return this.date_creation;
  }
  set dateCreation(value: Date) {
    this.date_creation = value;
  }
}
