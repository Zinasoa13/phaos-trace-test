import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TYPES_MOUVEMENT } from '../historique.sql';
import type { TypeMouvement } from '../historique.sql';

export class FiltreHistoriqueDto {
  @IsOptional()
  @IsIn(TYPES_MOUVEMENT as unknown as string[])
  type?: TypeMouvement;

  /** Nom, téléphone, n° de série, lot, projet, région… */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsDateString()
  date_debut?: string;

  @IsOptional()
  @IsDateString()
  date_fin?: string;

  /** Superadmin uniquement : restreindre à une entreprise. */
  @IsOptional()
  @IsUUID()
  entreprise_id?: string;

  @IsOptional()
  @IsUUID()
  produit_id?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number = 50;
}
