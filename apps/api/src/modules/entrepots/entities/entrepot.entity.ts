import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
  ManyToMany,
  JoinTable,
} from 'typeorm';
import { Produit } from '../../products/entities/produit.entity';
import { Organization } from '../../organizations/entities/organization.entity';

export const ENTREPOT_DEFAUT_ID = '00000000-0000-4000-8000-000000000001';
export const ENTREPOT_DEFAUT_CODE = 'ENTREPOT_DEFAUT';

@Entity('entrepots')
export class Entrepot {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100, unique: true })
  code!: string;

  @Column({ type: 'varchar', length: 200 })
  nom!: string;

  @Column({ type: 'varchar', length: 255 })
  libelle_lieu!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'boolean', default: false })
  is_default!: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  dolibarr_warehouse_id?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  region?: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  district?: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  commune?: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  adresse?: string;

  @Column({ type: 'double precision', nullable: true })
  latitude?: number;

  @Column({ type: 'double precision', nullable: true })
  longitude?: number;

  @Column({ type: 'integer', default: 0 })
  stock_disponible!: number;

  @Column({ type: 'boolean', default: false })
  alerte_regularisation_stock!: boolean;

  @Column({ type: 'boolean', default: true })
  est_actif!: boolean;

  @OneToMany(() => Produit, (produit) => produit.entrepot)
  produits?: Produit[];

  @ManyToMany(() => Organization)
  @JoinTable({
    name: 'entrepots_organizations',
    joinColumn: { name: 'entrepot_id', referencedColumnName: 'id' },
    inverseJoinColumn: {
      name: 'organization_id',
      referencedColumnName: 'id',
    },
  })
  organizations?: Organization[];

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;

  ajusterStock(deltaStock: number): void {
    const prochainStock = this.stock_disponible + deltaStock;
    if (prochainStock < 0) {
      throw new Error(
        `Stock insuffisant dans l'entrepôt "${this.nom}" (${this.id}) : stock actuel ${this.stock_disponible}, variation ${deltaStock}.`,
      );
    }

    this.stock_disponible = prochainStock;
  }
}