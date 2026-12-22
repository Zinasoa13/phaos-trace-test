import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  NATURES_PIECE,
  TYPES_BENEFICIAIRE_PHOTO,
  TYPES_MOUVEMENT_PHOTO,
} from '../mouvements-photos.sql';

export class FiltreMouvementsPhotosDto {
  /** Mois du mouvement, format AAAA-MM. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'Le mois doit être au format AAAA-MM.',
  })
  mois?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  region?: string;

  @IsOptional()
  @IsIn(TYPES_MOUVEMENT_PHOTO)
  type_mouvement?: string;

  /** PHOTO (photos terrain) ou FACTURE (factures de paiement). */
  @IsOptional()
  @IsIn(NATURES_PIECE)
  nature?: string;

  @IsOptional()
  @IsIn(TYPES_BENEFICIAIRE_PHOTO)
  beneficiaire_type?: string;

  /** Recherche libre sur le nom du ménage / de l'acheteur. */
  @IsOptional()
  @IsString()
  @MaxLength(150)
  beneficiaire?: string;

  @IsOptional()
  @IsUUID()
  entreprise_id?: string;

  @IsOptional()
  @IsUUID()
  ministere_id?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limite?: number;
}
