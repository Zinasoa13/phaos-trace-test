import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateScrapDto {
  @ValidateIf((o: CreateScrapDto) => !o.numero_serie)
  @IsUUID('4', { message: 'Le produit_id doit être un UUID valide.' })
  @IsNotEmpty({
    message: 'Un produit_id ou un numero_serie est obligatoire.',
  })
  produit_id?: string;

  @ValidateIf((o: CreateScrapDto) => !o.produit_id)
  @IsString()
  @IsNotEmpty({
    message: 'Un numero_serie ou un produit_id est obligatoire.',
  })
  numero_serie?: string;

  @IsString()
  @IsNotEmpty({ message: 'Le motif technique de mise au rebut est obligatoire.' })
  motif!: string;

  @IsUUID('4', { message: "L'entrepôt doit être un UUID valide." })
  @IsNotEmpty({ message: "L'entrepôt est obligatoire." })
  entrepot_id!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'La région ne peut pas être vide.' })
  region?: string;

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
  date_rebut?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos_urls?: string[];
}
