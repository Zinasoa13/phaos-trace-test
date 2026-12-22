import { Type } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';
import { CreateOrganizationDto } from '../../../organizations/dto/create-organization.dto';

/**
 * Compte du responsable d'entreprise créé en même temps que l'entreprise.
 * Le mot de passe temporaire est généré côté serveur.
 */
export class CreateResponsableEntrepriseDto {
  @IsString()
  @IsNotEmpty({ message: "Le nom d'utilisateur du responsable est obligatoire." })
  @Length(3, 50, { message: "Le nom d'utilisateur doit contenir entre 3 et 50 caractères." })
  nom_utilisateur: string;

  @IsEmail({}, { message: 'Adresse email du responsable invalide.' })
  @IsNotEmpty({ message: "L'adresse email du responsable est obligatoire." })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Le prénom du responsable est obligatoire.' })
  prenom: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom du responsable est obligatoire.' })
  nom: string;

  /** Contact du responsable (repris dans `contact_responsable` de l'entreprise). */
  @IsString()
  @IsOptional()
  telephone?: string;

  /** Adresse du responsable (siège social si non renseigné sur l'entreprise). */
  @IsString()
  @IsOptional()
  adresse?: string;

  /** Rôle RESPONSABLE_ENTREPRISE ; résolu côté serveur s'il est absent. */
  @IsUUID(4, { message: "L'identifiant du rôle doit être un UUID valide." })
  @IsOptional()
  id_role?: string;
}

/**
 * Création couplée : entreprise (Tiers Dolibarr synchronisé) + responsable
 * d'entreprise rattaché, en une seule requête HTTP.
 */
export class CreateEnterpriseWithManagerDto extends CreateOrganizationDto {
  @ValidateNested()
  @Type(() => CreateResponsableEntrepriseDto)
  responsable!: CreateResponsableEntrepriseDto;
}
