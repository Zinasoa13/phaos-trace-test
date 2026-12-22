import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  CanalDistribution,
  StatutPaiementDistribution,
} from '../entities/distribution.entity/distribution.entity';

/**
 * Création d'une distribution terrain.
 *
 * Le formulaire ne saisit plus les informations du bénéficiaire : il sélectionne
 * un projet et un ménage importé. Les champs dénormalisés de la distribution
 * (nom, prénom, pièce d'identité, localisation, projet, bailleur) sont dérivés
 * côté serveur à partir de ces deux identifiants.
 */
export class CreateDistributionDto {
  @IsOptional()
  @IsUUID('all', { message: 'produit_id doit être un UUID valide.' })
  produit_id?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code_qr?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  numero_serie?: string;

  @IsEnum(CanalDistribution, { message: 'canal doit être gratuit ou subventionne.' })
  canal!: CanalDistribution;

  /** Projet sélectionné dans la liste déroulante. */
  @IsUUID('all', { message: 'projet_id doit être un UUID valide.' })
  projet_id!: string;

  /** Ménage importé sélectionné (nom actuel de l'API mobile/web). */
  @IsOptional()
  @IsUUID('all', { message: 'menage_id doit être un UUID valide.' })
  menage_id?: string;

  /** Alias historique de menage_id conservé pour compatibilité. */
  @IsOptional()
  @IsUUID('all', { message: 'beneficiaire_id doit être un UUID valide.' })
  beneficiaire_id?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'La région ne peut pas être vide.' })
  region?: string;

  @ValidateIf((dto: CreateDistributionDto) => dto.canal === CanalDistribution.SUBVENTIONNE)
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.01)
  prix!: number;

  @ValidateIf((dto: CreateDistributionDto) => dto.canal === CanalDistribution.SUBVENTIONNE)
  @IsIn([StatutPaiementDistribution.EN_ATTENTE, StatutPaiementDistribution.PAYE], {
    message: 'statut_paiement est obligatoire et doit être en_attente ou paye pour une distribution subventionnée.',
  })
  statut_paiement!: StatutPaiementDistribution;

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsLatitude()
  latitude!: number;

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsLongitude()
  longitude!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000)
  precision_gps?: number;

  @IsDateString({}, { message: 'date_capture_appareil doit être une date ISO valide.' })
  date_capture_appareil!: string;

  @IsOptional()
  @IsString()
  facture_paiement_url?: string;
}
