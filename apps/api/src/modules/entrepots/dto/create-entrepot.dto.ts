import {
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateEntrepotDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  nom!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9_-]+$/)
  code?: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  entrepriseIds!: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  lots?: string[];

  /**
   * Identifiants UUID des lots (nouvelle API) ; `lots` reste accepté pour
   * les références de lot envoyées par le formulaire web existant.
   */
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
}
