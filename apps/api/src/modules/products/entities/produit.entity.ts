import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { LotImport } from '../../imports/entities/lot-import.entity';
import { LotProduit } from './lot-produit.entity';
import { CodeQR, StatutCodeQr } from '../../qr/entities/code-qr.entity';
import { Distribution } from '../../distributions/entities/distribution.entity/distribution.entity';
import {
  Entrepot,
  ENTREPOT_DEFAUT_ID,
} from '../../entrepots/entities/entrepot.entity';

export interface AspectsTechniquesProduit {
  type_foyer: string;
  materiaux_utilises: string;
  modeles_disponibles: string;
  masse_foyer: string | null;
  dimensions_principales: string | null;
  performance_bois_de_feu: string | null;
  performance_charbon_de_bois: string | null;
  durabilite: string | null;
  capacite_de_production_par_atelier: string | null;
  capacite_totale_de_production: string | null;
  capacite_de_stockage: string | null;
  conformite: string;
  norme_reference?: string | null;
}

export enum StatutConformite {
  EN_ATTENTE = 'en_attente',
  CONFORME = 'conforme',
  VALIDE = 'valide',
  NON_CONFORME = 'non_conforme',
  NON_CONFORME_MINEUR = 'non_conforme_mineur',
  NON_CONFORME_MAJEUR = 'non_conforme_majeur',
}

export enum StatutStock {
  EN_ATTENTE = 'en_attente',
  EN_STOCK = 'en_stock',
  BLOQUE = 'bloque',
  DISTRIBUE = 'distribue',
  SOUS_GARANTIE = 'sous_garantie',
  REFORME = 'reforme',
}

export enum StatutVenteProduit {
  VENTE_FINALE = 'vente finale',
  VENTE_A_REVENDEUR = 'vente à revendeur',
  VENTE_FINALE_PAR_REVENDEUR = 'vente finale par revendeur',
}

@Entity('produits')
export class Produit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100, unique: true })
  numero_serie!: string;

  /** Identifiant métier du produit (segment unique du numéro de série). */
  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  id_produit?: string;

  /** Code court de l'entreprise propriétaire (ex: PHAOS, FBA). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  entreprise?: string;

  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  reference_lot?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  categorie?: string;

  @Column({ type: 'varchar', length: 100 })
  modele!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  combustible?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  materiau?: string;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value?: number) => value,
      from: (value?: string | number) => (value !== null && value !== undefined ? parseFloat(value as string) : undefined),
    },
  })
  prix_indicatif?: number;

  @Column({ type: 'float', nullable: true })
  masse?: number;

  @Column({ type: 'float', nullable: true })
  rendement?: number;

  @Column({ type: 'float', nullable: true })
  economie_combustible?: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  dimensions?: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  conformite?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  aspects_techniques?: AspectsTechniquesProduit;

  /** Chambre de combustion (ex: « Chambre secondaire »). */
  @Column({ type: 'varchar', length: 150, nullable: true })
  chambre_combustion?: string;

  /** Épaisseur de l'insert en millimètres. */
  @Column({ type: 'float', nullable: true })
  epaisseur_insert?: number;

  /** Épaisseur de la coque en millimètres. */
  @Column({ type: 'float', nullable: true })
  epaisseur_coque?: number;

  /** Hauteur de pose de la marmite en millimètres. */
  @Column({ type: 'float', nullable: true })
  hauteur_pose_marmite?: number;

  /** Durée de vie estimée (ex: « 5 ans »). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  duree_vie?: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  norme_reference?: string | null;

  /** Nombre d'unités représentées par cette ligne produit. */
  @Column({ type: 'integer', default: 1 })
  unites!: number;

  @Column({
    type: 'enum',
    enum: StatutConformite,
    enumName: 'statut_conformite_enum',
    default: StatutConformite.EN_ATTENTE,
  })
  statut_conformite!: StatutConformite;

  @Column({ type: 'float', nullable: true })
  score_risque?: number;

  @Column({ type: 'text', array: true, nullable: true })
  motifs_non_conformite?: string[];

  @Column({
    type: 'enum',
    enum: StatutStock,
    enumName: 'statut_stock_enum',
    default: StatutStock.EN_ATTENTE,
  })
  statut_stock!: StatutStock;

  @Column({
    type: 'enum',
    enum: StatutVenteProduit,
    enumName: 'statut_vente_produit_enum',
    nullable: true,
  })
  statut_vente?: StatutVenteProduit | null;

  // Entrepôt courant auquel le produit est rattaché
  @Index()
  @Column({ type: 'uuid', default: ENTREPOT_DEFAUT_ID })
  entrepot_id!: string;

  @ManyToOne(() => Entrepot, (entrepot) => entrepot.produits, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'entrepot_id' })
  entrepot?: Entrepot;

  // Clé étrangère et relation vers LotImport
  @Index()
  @Column({ type: 'uuid', nullable: true })
  lot_import_id?: string;

  @ManyToOne(() => LotImport, (lot) => lot.produits, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'lot_import_id' })
  lotImport?: LotImport;

  // Clé étrangère et relation vers LotProduit
  @Index()
  @Column({ type: 'uuid', nullable: true })
  lot_produit_id?: string;

  @ManyToOne(() => LotProduit, (lot) => lot.produits, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'lot_produit_id' })
  lotProduit?: LotProduit;

  // Identifiant Dolibarr (Tâche 3.3) — null tant que la fiche n'a pas été synchronisée
  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  id_produit_dolibarr?: string | null;

  // Clé étrangère et relation vers CodeQR actif (Tâches 3.2 & 4.3)
  @Index()
  @Column({ type: 'uuid', nullable: true })
  code_qr_id?: string;

  @OneToOne(() => CodeQR, (codeQr) => codeQr.produit, {
    nullable: true,
  })
  @JoinColumn({ name: 'code_qr_id' })
  codeQr?: CodeQR;

  @OneToOne(() => Distribution, (distribution) => distribution.produit)
  distribution?: Distribution;

  rattacherAEntrepotEnStock(entrepotId: string): void {
    this.entrepot_id = entrepotId;
    this.statut_stock = StatutStock.EN_STOCK;
  }

  get estBloque(): boolean {
    return (
      this.codeQr?.statut === StatutCodeQr.BLOQUE ||
      this.statut_stock === StatutStock.BLOQUE
    );
  }

  verifierEligibiliteDistribution(): boolean {
    if (this.statut_stock === StatutStock.BLOQUE) {
      throw new Error(
        `Opération interdite : le produit "${this.numero_serie}" est verrouillé.`,
      );
    }

    if (this.codeQr?.statut === StatutCodeQr.BLOQUE) {
      throw new Error(
        `Opération interdite : le produit "${this.numero_serie}" est associé à un QR code bloqué suite à un incident critique.`,
      );
    }

    return true;
  }

  peutEtreDistribue(): boolean {
    if (
      this.statut_stock === StatutStock.BLOQUE ||
      this.codeQr?.statut === StatutCodeQr.BLOQUE
    ) {
      return false;
    }
    return true;
  }

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;

  get entrepotId(): string {
    return this.entrepot_id;
  }
  set entrepotId(value: string) {
    this.entrepot_id = value;
  }

  get numeroSerie(): string {
    return this.numero_serie;
  }
  set numeroSerie(value: string) {
    this.numero_serie = value;
  }

  get referenceLot(): string | undefined {
    return this.reference_lot;
  }
  set referenceLot(value: string | undefined) {
    this.reference_lot = value;
  }

  get prixIndicatif(): number | undefined {
    return this.prix_indicatif;
  }
  set prixIndicatif(value: number | undefined) {
    this.prix_indicatif = value;
  }

  get economieCombustible(): number | undefined {
    return this.economie_combustible;
  }
  set economieCombustible(value: number | undefined) {
    this.economie_combustible = value;
  }

  get statutConformite(): StatutConformite {
    return this.statut_conformite;
  }
  set statutConformite(value: StatutConformite) {
    this.statut_conformite = value;
  }

  get statutStock(): StatutStock {
    return this.statut_stock;
  }
  set statutStock(value: StatutStock) {
    this.statut_stock = value;
  }

  get lotImportId(): string | undefined {
    return this.lot_import_id;
  }
  set lotImportId(value: string | undefined) {
    this.lot_import_id = value;
  }

  get lotProduitId(): string | undefined {
    return this.lot_produit_id;
  }
  set lotProduitId(value: string | undefined) {
    this.lot_produit_id = value;
  }

  get scoreRisque(): number | undefined {
    return this.score_risque;
  }
  set scoreRisque(value: number | undefined) {
    this.score_risque = value;
  }

  get motifsNonConformite(): string[] | undefined {
    return this.motifs_non_conformite;
  }
  set motifsNonConformite(value: string[] | undefined) {
    this.motifs_non_conformite = value;
  }

  get codeQrId(): string | undefined {
    return this.code_qr_id;
  }
  set codeQrId(value: string | undefined) {
    this.code_qr_id = value;
  }

  get idProduitDolibarr(): string | null | undefined {
    return this.id_produit_dolibarr;
  }
  set idProduitDolibarr(value: string | null | undefined) {
    this.id_produit_dolibarr = value;
  }

  get dateCreation(): Date {
    return this.date_creation;
  }
  set dateCreation(value: Date) {
    this.date_creation = value;
  }

  get dateMiseAJour(): Date {
    return this.date_mise_a_jour;
  }
  set dateMiseAJour(value: Date) {
    this.date_mise_a_jour = value;
  }
}