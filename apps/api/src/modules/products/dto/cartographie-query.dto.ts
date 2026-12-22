import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { StatutStock } from '../entities/produit.entity';

export class CartographieQueryDto {
  @IsOptional()
  @IsUUID('4', { message: 'entrepriseId doit être un UUID valide.' })
  entrepriseId?: string;

  @IsOptional()
  @IsEnum(StatutStock, { message: 'statut ne correspond pas à un statut produit valide.' })
  statut?: StatutStock;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  modele?: string;

  @IsOptional()
  @IsDateString({}, { message: 'dateDebut doit être une date ISO valide.' })
  dateDebut?: string;

  @IsOptional()
  @IsDateString({}, { message: 'dateFin doit être une date ISO valide.' })
  dateFin?: string;
}
