import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

/** Chaîne vide → null (champ vidé volontairement), espaces superflus retirés. */
const texteOuNull = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === null || value === undefined) return value;
    const texte = (
      typeof value === 'string' || typeof value === 'number'
        ? String(value)
        : ''
    )
      .trim()
      .replace(/\s+/g, ' ');
    return texte === '' ? null : texte;
  });

/**
 * Modification d'un client ministère par le superadmin (colonnes du tableau).
 * Un champ absent n'est pas modifié ; un champ vide est effacé (sauf le nom,
 * obligatoire). Le format du contact et de l'email est contrôlé par le service.
 */
export class UpdateClientInstitutionnelDto {
  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(150)
  nom?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(255)
  nom_responsable?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(50)
  contact?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(500)
  adresse?: string | null;

  @IsOptional()
  @texteOuNull()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(255)
  email?: string | null;
}
