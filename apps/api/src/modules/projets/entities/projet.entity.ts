import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Distribution } from '../../distributions/entities/distribution.entity/distribution.entity';
import { Organization } from '../../organizations/entities/organization.entity';
import { ProjetRegion } from './projet-region.entity';

export enum StatutDelaiProjet {
  A_TEMPS = 'A_TEMPS',
  APPROCHE_ECHEANCE = 'APPROCHE_ECHEANCE',
  EN_RETARD = 'EN_RETARD',
}

export interface CompteAReboursProjet {
  statut_delai: StatutDelaiProjet;
  couleur: 'vert' | 'orange' | 'rouge';
  libelle: string;
  jours_restants: number | null;
  heures_restantes: number | null;
  jours_retard: number | null;
  hors_fenetre: boolean;
}

/**
 * Projet PHAOS TRACE.
 *
 * Un projet couvre une ou plusieurs des 24 régions de Madagascar et est
 * rattaché à une distribution. Les références ministère/bailleur sont
 * optionnelles : elles peuvent être renseignées par identifiant, par nom,
 * ou par les deux.
 */
@Entity('projets')
export class Projet {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 200 })
  titre!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  /** Régions sélectionnées parmi le référentiel des 24 régions. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  regions!: string[];

  @OneToMany(() => ProjetRegion, (pr) => pr.projet)
  regionsQuotas?: ProjetRegion[];

  quota_total_foyers?: number;
  total_foyers_distribues?: number;

  @Column({ name: 'ministere_id', type: 'uuid', nullable: true })
  ministere_id!: string | null;

  @Column({ name: 'nom_ministere', type: 'varchar', length: 150, nullable: true })
  nom_ministere!: string | null;

  @ManyToOne(() => Organization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ministere_id' })
  ministere?: Organization | null;

  @Column({ name: 'bailleur_id', type: 'uuid', nullable: true })
  bailleur_id!: string | null;

  @Column({ name: 'nom_bailleur', type: 'varchar', length: 150, nullable: true })
  nom_bailleur!: string | null;

  @ManyToOne(() => Organization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'bailleur_id' })
  bailleur?: Organization | null;

  @Column({ name: 'distribution_id', type: 'uuid', nullable: true })
  distribution_id!: string | null;

  @ManyToOne(() => Distribution, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'distribution_id' })
  distribution?: Distribution | null;

  @Column({
    name: 'date_distribution_prevue',
    type: 'timestamptz',
    nullable: true,
  })
  date_distribution_prevue!: Date | null;

  @Column({
    name: 'date_debut_distribution',
    type: 'timestamptz',
    nullable: true,
  })
  date_debut_distribution!: Date | null;

  @Column({
    name: 'date_fin_distribution',
    type: 'timestamptz',
    nullable: true,
  })
  date_fin_distribution!: Date | null;

  @Column({
    name: 'statut_delai',
    type: 'enum',
    enum: StatutDelaiProjet,
    enumName: 'statut_delai_projet_enum',
    default: StatutDelaiProjet.A_TEMPS,
  })
  statut_delai!: StatutDelaiProjet;

  @Column({
    name: 'hors_fenetre_distribution',
    type: 'boolean',
    default: false,
  })
  hors_fenetre_distribution!: boolean;

  compte_a_rebours?: CompteAReboursProjet;

  @CreateDateColumn({ name: 'date_creation', type: 'timestamptz' })
  date_creation!: Date;

  @UpdateDateColumn({ name: 'date_mise_a_jour', type: 'timestamptz' })
  date_mise_a_jour!: Date;
}
