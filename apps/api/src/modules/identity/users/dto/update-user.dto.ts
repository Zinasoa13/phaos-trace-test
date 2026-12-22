import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { AgentType } from '../../../../common/enums';

export class UpdateUserDto {
  @IsEmail({}, { message: 'Adresse email invalide.' })
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  prenom?: string;

  @IsString()
  @IsOptional()
  prenoms?: string;

  @IsString()
  @IsOptional()
  nom?: string;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  nom_responsable?: string;

  @IsString()
  @IsOptional()
  telephone?: string;

  @IsString()
  @IsOptional()
  contact?: string;

  @IsString()
  @IsOptional()
  adresse?: string;

  @IsString()
  @Matches(/^(?:\d{4}|\d{6})$/, {
    message: 'Le code PIN doit contenir 4 chiffres pour un Agent terrain ou 6 pour un Revendeur.',
  })
  @IsOptional()
  code_pin?: string;

  @IsUUID('all', { message: "L'identifiant de l'entrepôt doit être un UUID valide." })
  @IsOptional()
  id_entrepot?: string | null;

  @IsString()
  @IsOptional()
  sous_role?: string;

  @IsString()
  @IsOptional()
  dolibarr_tiers_id?: string;

  @IsUUID(4, { message: "L'identifiant du rôle doit être un UUID valide." })
  @IsOptional()
  id_role?: string;

  @IsUUID(4, { message: "L'identifiant de l'organisation doit être un UUID valide." })
  @IsOptional()
  id_organisation?: string | null;

  /** Projets portés par un compte Ministère/Bailleur (liste exacte). */
  @IsArray()
  @IsUUID('all', { each: true, message: 'Chaque projet doit être un UUID valide.' })
  @IsOptional()
  projet_ids?: string[];

  @IsEnum(AgentType, { message: "Type d'agent invalide." })
  @IsOptional()
  type_agent?: AgentType;

  @IsBoolean()
  @IsOptional()
  est_actif?: boolean;

  @IsBoolean()
  @IsOptional()
  est_suspendu?: boolean;
}
