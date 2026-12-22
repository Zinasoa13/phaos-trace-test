import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { NOMS_REGIONS_MADAGASCAR } from '../regions-madagascar';

const REGIONS_VALIDE: string[] = [...NOMS_REGIONS_MADAGASCAR];

export class RegionQuotaDto {
  @IsString()
  @IsNotEmpty({ message: 'Le nom de la région est obligatoire.' })
  @IsIn(REGIONS_VALIDE, {
    message: 'Chaque région doit faire partie des 24 régions de Madagascar.',
  })
  region!: string;

  @Type(() => Number)
  @IsInt({ message: 'quota_foyers doit être un entier.' })
  @Min(1, { message: 'quota_foyers doit être strictement positif (> 0).' })
  quota_foyers!: number;
}

export class CreateProjetDto {
  @IsString()
  @IsNotEmpty({ message: 'Le titre du projet est obligatoire.' })
  @MaxLength(200)
  titre!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @ValidateIf((o: CreateProjetDto) => !o.regions_quotas?.length)
  @IsArray()
  @ArrayNotEmpty({ message: 'Au moins une région doit être sélectionnée.' })
  @ArrayMaxSize(24)
  @IsString({ each: true })
  @IsIn(REGIONS_VALIDE, {
    each: true,
    message: 'Chaque région doit faire partie des 24 régions de Madagascar.',
  })
  regions?: string[];

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty({
    message: 'Au moins une région avec quota doit être fournie.',
  })
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => RegionQuotaDto)
  regions_quotas?: RegionQuotaDto[];

  @IsUUID('all')
  @IsOptional()
  bailleurMinistereId?: string;

  @IsUUID('all')
  @IsOptional()
  bailleur_ministere_id?: string;

  @IsUUID('all')
  @IsOptional()
  ministere_id?: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  nom_ministere?: string;

  @IsUUID('all')
  @IsOptional()
  bailleur_id?: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  nom_bailleur?: string;

  @IsUUID('all', { message: 'L’identifiant de distribution doit être un UUID.' })
  @IsOptional()
  distribution_id?: string;

  @IsDateString()
  @IsOptional()
  date_distribution_prevue?: string;

  @IsDateString()
  @IsOptional()
  date_debut_distribution?: string;

  @IsDateString()
  @IsOptional()
  date_fin_distribution?: string;
}
