import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Produit } from '../../products/entities/produit.entity';
import { Distribution } from '../../distributions/entities/distribution.entity/distribution.entity';
import { Projet } from '../../projets/entities/projet.entity';

export enum StatutAchatMenage {
  VALIDEE = 'validee',
  NON_VALIDEE = 'non_validee',
}

export enum StatutVenteMenage {
  NON_VALIDEE = 'NON_VALIDEE',
  VALIDEE = 'VALIDEE',
}

export enum TypeOperationMenage {
  VENTE = 'VENTE',
  DISTRIBUTION = 'DISTRIBUTION',
}

export enum StatutValidationMenage {
  VALIDEE = 'VALIDEE',
  NON_VALIDEE = 'NON_VALIDEE',
}

export enum CanalMenage {
  NON_DEFINI = 'non-définis',
  VENTE = 'vente',
  DISTRIBUTION = 'distribution',
}

export enum SourceEnergieMenage {
  CHARBON = 'charbon',
  BOIS_DE_CHAUFFE = 'bois_de_chauffe',
  AUTRE = 'autre',
}

@Entity('beneficiaires')
@Index('IDX_beneficiaires_localisation', [
  'faritra',
  'distrika',
  'kaominina',
  'fokontany',
])
export class Beneficiaire {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'varchar', length: 150, nullable: true })
  district?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 150, nullable: true })
  commune?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 150 })
  nom_chef_menage!: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  sexe?: string | null;

  @Column({ type: 'integer', nullable: true })
  nombre_personnes?: number | null;

  @Column({ type: 'integer', nullable: true })
  nombre_adultes?: number | null;

  @Column({ type: 'integer', nullable: true })
  nombre_enfants?: number | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  situation_professionnelle?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 50, nullable: true })
  cin?: string | null;

  @Column({ type: 'text', nullable: true })
  adresse?: string | null;

  /** Source d'énergie utilisée par le ménage (charbon, bois de chauffe, autre à préciser). */
  @Index()
  @Column({ type: 'varchar', length: 100, nullable: true })
  source_energie?: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  source_energie_precision?: string | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  produit_id?: string | null;

  @ManyToOne(() => Produit, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'produit_id' })
  produit?: Produit | null;

  // --- Champs de compatibilité import Excel (Tâche 1.3) ---

  @Index()
  @Column({ type: 'varchar', length: 150, nullable: true })
  nom?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 120, nullable: true })
  entreprise?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 50, nullable: true })
  telephone?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 150, nullable: true })
  village?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 150, nullable: true })
  region?: string | null;

  @Column({ type: 'double precision', nullable: true })
  latitude?: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude?: number | null;

  /** Code, référence ou libellé du foyer / ménage. */
  @Index()
  @Column({ type: 'varchar', length: 150, nullable: true })
  menage?: string | null;

  // --- Colonnes malagasy issues des fichiers Excel FOYER AMELIORE (Tâche 1.3) ---
  // Les noms de propriétés et de colonnes PostgreSQL sont conservés en malagasy ;
  // la restitution API et l'affichage Web sont traduits en français.

  /** Faritra (région). */
  @Index('IDX_beneficiaires_faritra')
  @Column({ type: 'varchar', length: 150, nullable: true })
  faritra?: string | null;

  /** Distrika (district). */
  @Index('IDX_beneficiaires_distrika')
  @Column({ type: 'varchar', length: 150, nullable: true })
  distrika?: string | null;

  /** Kaominina (commune). */
  @Index('IDX_beneficiaires_kaominina')
  @Column({ type: 'varchar', length: 150, nullable: true })
  kaominina?: string | null;

  /** Fokontany (village / quartier). */
  @Index('IDX_beneficiaires_fokontany')
  @Column({ type: 'varchar', length: 150, nullable: true })
  fokontany?: string | null;

  /** N° (numéro d'ordre de la ligne dans le fichier). */
  @Index('IDX_beneficiaires_numero_ordre')
  @Column({ type: 'varchar', length: 50, nullable: true })
  numero_ordre?: string | null;

  /** Numéro de série du ménage / foyer. */
  @Index('UQ_beneficiaires_numero_serie', {
    unique: true,
    where: '"numero_serie" IS NOT NULL',
  })
  @Column({ type: 'varchar', length: 100, nullable: true })
  numero_serie?: string | null;

  @Index('IDX_beneficiaires_canal')
  @Column({ type: 'varchar', length: 30, default: CanalMenage.NON_DEFINI })
  canal!: CanalMenage;

  /** Anarana sy Fanampin'ny Loham-pianakaviana (nom et prénoms du chef de ménage). */
  @Index('IDX_beneficiaires_anarana')
  @Column({ type: 'varchar', length: 255, nullable: true })
  anarana_sy_fanampiny_loham_pianakaviana?: string | null;

  /** Lahy / Vavy (sexe : L/V). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  lahy_vavy?: string | null;

  /** Asa fanao (profession / activité). */
  @Index('IDX_beneficiaires_asa_fanao')
  @Column({ type: 'varchar', length: 150, nullable: true })
  asa_fanao?: string | null;

  /** Type de foyer (fatana) : colonne « Type de foyer(s) » du fichier importé. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  type_foyer?: string | null;

  /**
   * Vrai pour les ménages importés depuis l'ajout de la colonne « Type de
   * foyer » : leur type de foyer est alors contrôlé (anomalie s'il est vide).
   * Faux pour les ménages importés avant, dont le champ reste vide.
   */
  @Column({ type: 'boolean', default: false })
  type_foyer_requis!: boolean;

  /** Laharan'ny karapanondro (CIN). */
  @Index('IDX_beneficiaires_cin_malagasy')
  @Column({ type: 'varchar', length: 50, nullable: true })
  laharan_ny_karapanondro?: string | null;

  /** Laharana telefaonina (numéro de téléphone). */
  @Index('IDX_beneficiaires_telephone_malagasy')
  @Column({ type: 'varchar', length: 50, nullable: true })
  laharana_telefaonina?: string | null;

  /** Adiresy mazava (adresse détaillée). */
  @Column({ type: 'text', nullable: true })
  adiresy_mazava?: string | null;

  /** Isan'ny ao an-trano (nombre de personnes dans le ménage). */
  @Column({ type: 'integer', nullable: true })
  isan_ny_ao_an_trano?: number | null;

  /** Lehibe (nombre d'adultes). */
  @Column({ type: 'integer', nullable: true })
  lehibe?: number | null;

  /** Ankizy (nombre d'enfants). */
  @Column({ type: 'integer', nullable: true })
  ankizy?: number | null;

  /** Sonia (observations / commentaires du fichier). */
  @Column({ type: 'text', nullable: true })
  sonia?: string | null;

  @Column({ type: 'boolean', default: false })
  achat_validee!: boolean;

  @Index()
  @Column({
    type: 'varchar',
    length: 30,
    default: StatutAchatMenage.NON_VALIDEE,
  })
  statut_achat!: StatutAchatMenage;

  @Index('IDX_beneficiaires_statut_vente')
  @Column({
    type: 'enum',
    enum: StatutVenteMenage,
    enumName: 'statut_vente_menage_enum',
    default: StatutVenteMenage.NON_VALIDEE,
  })
  statut_vente!: StatutVenteMenage;

  @Index('IDX_beneficiaires_type_operation')
  @Column({ type: 'varchar', length: 30, nullable: true })
  type_operation?: TypeOperationMenage | null;

  @Index('IDX_beneficiaires_statut_validation')
  @Column({
    type: 'varchar',
    length: 30,
    default: StatutValidationMenage.NON_VALIDEE,
  })
  statut_validation!: StatutValidationMenage;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  lot_import_id?: string | null;

  // --- Chaînage Ménage → Distribution → Projet → Ministère/Bailleur ---

  @Index('IDX_beneficiaires_distribution_id')
  @Column({ type: 'uuid', nullable: true })
  distribution_id?: string | null;

  @ManyToOne(() => Distribution, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'distribution_id' })
  distribution?: Distribution | null;

  @Index('IDX_beneficiaires_projet_id')
  @Column({ type: 'uuid', nullable: true })
  projet_id?: string | null;

  @ManyToOne(() => Projet, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'projet_id' })
  projet?: Projet | null;

  @CreateDateColumn({ type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  date_mise_a_jour!: Date;
}

export { Beneficiaire as Menage };
