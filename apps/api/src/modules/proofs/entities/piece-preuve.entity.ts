import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Distribution } from '../../distributions/entities/distribution.entity/distribution.entity';
import { Vente } from '../../ventes/entities/vente.entity';
import { Retour } from '../../sav/entities/retour.entity';
import { Rebut } from '../../sav/entities/rebut.entity';

export enum TypeSourcePiecePreuve {
  DISTRIBUTION = 'distribution',
  VENTE = 'vente',
  RETOUR = 'retour',
  REBUT = 'rebut',
}

@Entity('pieces_preuve')
@Index(['source_type', 'source_id'])
export class PiecePreuve {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({
    type: 'enum',
    enum: TypeSourcePiecePreuve,
    enumName: 'type_source_piece_preuve_enum',
  })
  type_source!: TypeSourcePiecePreuve;

  @Column({ type: 'text' })
  url_fichier!: string;

  @Column({ type: 'varchar', length: 120 })
  type_mime!: string;

  // Lien facultatif vers la transaction de distribution.
  @Index('IDX_pieces_preuve_distribution_id')
  @Column({ type: 'uuid', nullable: true })
  distribution_id?: string | null;

  @ManyToOne(() => Distribution, (distribution) => distribution.piecesPreuve, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'distribution_id' })
  distribution?: Distribution;

  @Index('IDX_pieces_preuve_vente_id')
  @Column({ type: 'uuid', nullable: true })
  vente_id?: string | null;

  @ManyToOne(() => Vente, (vente) => vente.piecesPreuve, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vente_id' })
  vente?: Vente;

  @Index('IDX_pieces_preuve_retour_id')
  @Column({ type: 'uuid', nullable: true })
  retour_id?: string | null;

  @ManyToOne(() => Retour, (retour) => retour.piecesPreuve, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'retour_id' })
  retour?: Retour;

  @Index('IDX_pieces_preuve_rebut_id')
  @Column({ type: 'uuid', nullable: true })
  rebut_id?: string | null;

  @ManyToOne(() => Rebut, (rebut) => rebut.piecesPreuve, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'rebut_id' })
  rebut?: Rebut;

  // Association polymorphique générique (distribution, vente, retour, rebut)
  @Column({ type: 'varchar', length: 50, nullable: true })
  source_type?: string;

  @Column({ type: 'uuid', nullable: true })
  source_id?: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  date_capture!: Date;
}
