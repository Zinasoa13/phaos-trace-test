import { IsNotEmpty, IsString, MinLength, IsEmail, ValidateIf } from 'class-validator';

export class LoginDto {
  /**
   * Adresse email de l'utilisateur (optionnel si nom d'utilisateur fourni)
   */
  @ValidateIf((o) => !o.nom_utilisateur)
  @IsEmail({}, { message: 'Adresse email invalide.' })
  @IsNotEmpty({ message: "L'adresse email ou le nom d'utilisateur est obligatoire." })
  email?: string;

  /**
   * Nom d'utilisateur (optionnel si email fourni)
   */
  @ValidateIf((o) => !o.email)
  @IsString({ message: "Le nom d'utilisateur doit être une chaîne de caractères." })
  @IsNotEmpty({ message: "Le nom d'utilisateur est obligatoire." })
  nom_utilisateur?: string;

  /**
   * Mot de passe du compte
   */
  @IsString({ message: 'Le mot de passe doit être une chaîne de caractères.' })
  @IsNotEmpty({ message: 'Le mot de passe est obligatoire.' })
  @MinLength(6, { message: 'Le mot de passe doit comporter au moins 6 caractères.' })
  mot_de_passe!: string;
}
