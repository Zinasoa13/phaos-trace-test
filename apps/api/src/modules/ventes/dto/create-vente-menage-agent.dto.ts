import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { MoyenPaiementVente } from '../entities/vente.entity';

export class CreateVenteMenageAgentDto {
  @IsUUID('4', { message: "L'identifiant du ménage doit être un UUID valide." })
  @IsNotEmpty({ message: 'Le ménage est obligatoire.' })
  menage_id!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'La région ne peut pas être vide.' })
  region?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? JSON.parse(value) : value))
  @IsArray()
  @IsUUID('4', { each: true })
  produit_ids?: string[];

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? JSON.parse(value) : value))
  @IsArray()
  @IsString({ each: true })
  numeros_serie?: string[];

  @IsOptional()
  @IsString()
  qr_code_foyer?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  prix_unitaire!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  montant_total?: number;

  @IsOptional()
  @IsEnum(MoyenPaiementVente)
  moyen_paiement?: MoyenPaiementVente;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsOptional()
  @IsDateString()
  date_vente?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? JSON.parse(value) : value))
  @IsArray()
  @IsString({ each: true })
  photos_urls?: string[];

  @IsOptional()
  @IsString()
  facture_paiement_url?: string;
}
