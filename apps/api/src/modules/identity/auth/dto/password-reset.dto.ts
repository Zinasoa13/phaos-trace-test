import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Règle commune aux mots de passe définis par réinitialisation. */
export const MOT_DE_PASSE_MIN = 8;
export const MOT_DE_PASSE_MAX = 128;

export class ForgotPasswordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  @IsNotEmpty({ message: "L'adresse e-mail est obligatoire." })
  @MaxLength(255)
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Lien de réinitialisation invalide.' })
  @MaxLength(128)
  token!: string;

  @IsString()
  @MinLength(MOT_DE_PASSE_MIN, {
    message: `Le mot de passe doit comporter au moins ${MOT_DE_PASSE_MIN} caractères.`,
  })
  @MaxLength(MOT_DE_PASSE_MAX, {
    message: `Le mot de passe ne peut pas dépasser ${MOT_DE_PASSE_MAX} caractères.`,
  })
  @Matches(/[A-Za-zÀ-ÿ]/, { message: 'Le mot de passe doit contenir au moins une lettre.' })
  @Matches(/\d/, { message: 'Le mot de passe doit contenir au moins un chiffre.' })
  nouveau_mot_de_passe!: string;
}
