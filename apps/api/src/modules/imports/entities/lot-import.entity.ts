import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Produit } from '../../products/entities/produit.entity';

export enum StatutLotImport {
  EN_COURS = 'en_cours',
  VALIDE = 'valide',
  REJETE = 'rejete',
}

@Entity('lots_import')
export class LotImport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  nom_fichier!: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  empreinte_fichier!: string; // Hash SHA-256 du fichier importé

  @Column({ type: 'integer', default: 0 })
  nombre_lignes!: number;

  @Column({
    type: 'enum',
    enum: StatutLotImport,
    enumName: 'statut_lot_import_enum',
    default: StatutLotImport.EN_COURS,
  })
  statut!: StatutLotImport;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  // Relation 1 -> * vers Produit
  @OneToMany(() => Produit, (produit) => produit.lotImport)
  produits!: Produit[];

  // Alias / Accesseurs de commodité
  get nomFichier(): string {
    return this.nom_fichier;
  }
  set nomFichier(value: string) {
    this.nom_fichier = value;
  }

  get empreinteFichier(): string {
    return this.empreinte_fichier;
  }
  set empreinteFichier(value: string) {
    this.empreinte_fichier = value;
  }

  get nombreLignes(): number {
    return this.nombre_lignes;
  }
  set nombreLignes(value: number) {
    this.nombre_lignes = value;
  }

  get dateCreation(): Date {
    return this.date_creation;
  }
  set dateCreation(value: Date) {
    this.date_creation = value;
  }
}
