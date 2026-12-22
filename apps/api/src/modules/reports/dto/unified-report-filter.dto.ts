import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';

export enum TypeRapport {
  ENTREPRISE = 'ENTREPRISE',
  MINISTERE = 'MINISTERE',
}

export class UnifiedReportFilterDto {
  @IsEnum(TypeRapport)
  type_rapport!: TypeRapport;

  @IsOptional()
  @IsString()
  @Length(1, 150)
  region?: string;

  @IsOptional()
  @IsDateString()
  date_debut?: string;

  @IsOptional()
  @IsDateString()
  date_fin?: string;

  @IsOptional()
  @IsUUID()
  projet_id?: string;

  @IsOptional()
  @IsUUID()
  entreprise_id?: string;

  /** Filtre par ministère (vue MINISTERE), réservé au superadmin. */
  @IsOptional()
  @IsUUID()
  ministere_id?: string;
}

export const FORMATS_EXPORT_RAPPORT = ['csv', 'xlsx', 'pdf'] as const;
export type FormatExportRapport = (typeof FORMATS_EXPORT_RAPPORT)[number];

/**
 * Paramètres de l'export : mêmes filtres que le rapport + le format. Le format
 * doit être déclaré ici, sinon la validation globale (forbidNonWhitelisted)
 * rejette la requête avec « property format should not exist ».
 */
export class UnifiedReportExportDto extends UnifiedReportFilterDto {
  @IsIn(FORMATS_EXPORT_RAPPORT, {
    message: 'Le format doit être csv, xlsx ou pdf.',
  })
  format!: FormatExportRapport;
}
