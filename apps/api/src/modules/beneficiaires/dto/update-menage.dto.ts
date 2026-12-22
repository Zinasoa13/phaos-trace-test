import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/** Chaîne vide → null (champ vidé volontairement), espaces retirés. */
const texteOuNull = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === null || value === undefined) return value;
    const texte = (
      typeof value === 'string' || typeof value === 'number' ? String(value) : ''
    ).trim();
    return texte === '' ? null : texte;
  });

/** '' → null, sinon nombre (la validation refuse ce qui n'est pas entier). */
const entierOuNull = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === null || value === undefined || value === '')
      return value === '' ? null : value;
    return typeof value === 'number' ? value : Number(value);
  });

/**
 * Modification d'un ménage par le superadmin (colonnes du tableau des
 * ménages). Un champ absent n'est pas modifié ; un champ vide est effacé.
 */
export class UpdateMenageDto {
  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(50)
  numero_ordre?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  anarana_sy_fanampiny_loham_pianakaviana?: string | null;

  /** L / V (ou Lahy / Vavy, Homme / Femme…), normalisé côté serveur. */
  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(30)
  lahy_vavy?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  faritra?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  distrika?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  kaominina?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  fokontany?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  asa_fanao?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  type_foyer?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(50)
  laharan_ny_karapanondro?: string | null;

  /** Numéro malgache (03X XX XXX XX), mis au format par le serveur. */
  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(50)
  laharana_telefaonina?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(2000)
  adiresy_mazava?: string | null;

  @IsOptional()
  @entierOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsInt({ message: 'Le nombre de personnes doit être un entier.' })
  @Min(0)
  @Max(200)
  isan_ny_ao_an_trano?: number | null;

  @IsOptional()
  @entierOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsInt({ message: "Le nombre d'adultes doit être un entier." })
  @Min(0)
  @Max(200)
  lehibe?: number | null;

  @IsOptional()
  @entierOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsInt({ message: "Le nombre d'enfants doit être un entier." })
  @Min(0)
  @Max(200)
  ankizy?: number | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(2000)
  sonia?: string | null;
}
