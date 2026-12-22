import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Mise à jour d'un entrepôt d'entreprise.
 * Tous les champs sont facultatifs. Fournir `lots` (références) ou `lotIds`
 * (UUID) déclenche le rattachement des lots, le déplacement des produits vers
 * cet entrepôt et la synchronisation Dolibarr.
 */
export class UpdateEntrepotDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  nom?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  entrepriseIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  lots?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  lotIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  adresse?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  est_actif?: boolean;
}
