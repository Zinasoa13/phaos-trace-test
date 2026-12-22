import {
  IsOptional,
  IsString,
  IsNumber,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * DTO validant la modification unilatérale d'une ligne d'import (Tâche 2.6).
 * Note : Le numéro de série n'est pas modifiable pour garantir la traçabilité.
 */
export class UpdateImportRowDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  modele?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  categorie?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  combustible?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  materiau?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  prix_indicatif?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  masse?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  rendement?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  economie_combustible?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  dimensions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  conformite?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  chambre_combustion?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  epaisseur_insert?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  epaisseur_coque?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  hauteur_pose_marmite?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  duree_vie?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  norme_reference?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1)
  unites?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference_lot?: string;
}
