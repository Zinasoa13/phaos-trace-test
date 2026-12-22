import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Modification de son propre profil (section Profil). Seuls les champs
 * d'identité et de contact sont modifiables ; le rôle, l'organisation et le
 * nom d'utilisateur technique restent gérés par l'administration.
 */
export class UpdateMonProfilDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  prenom?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nom?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Adresse email invalide.' })
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  telephone?: string;

  /** Requis uniquement pour changer l'email (identifiant de connexion). */
  @IsOptional()
  @IsString()
  mot_de_passe_actuel?: string;
}
