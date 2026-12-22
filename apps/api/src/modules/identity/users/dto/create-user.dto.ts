import {
  IsArray,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MinLength,
} from 'class-validator';
import { AgentType } from '../../../../common/enums';

export class CreateUserDto {
  /** Nom d'utilisateur (généré automatiquement pour un AGENT_TERRAIN). */
  @IsString()
  @IsOptional()
  @Length(3, 50, {
    message: "Le nom d'utilisateur doit contenir entre 3 et 50 caractères.",
  })
  nom_utilisateur?: string;

  /** Email (généré automatiquement pour un AGENT_TERRAIN). */
  @IsEmail({}, { message: 'Adresse email invalide.' })
  @IsOptional()
  email?: string;

  /** Mot de passe (généré automatiquement pour un AGENT_TERRAIN). */
  @IsString()
  @IsOptional()
  @MinLength(8, {
    message: 'Le mot de passe doit comporter au moins 8 caractères.',
  })
  mot_de_passe?: string;

  /** Prénoms de l'utilisateur (contrat français AGENT_TERRAIN). */
  @IsString()
  @IsOptional()
  prenoms?: string;

  /** Prénom de l'utilisateur (alias historique accepté). */
  @IsString()
  @IsOptional()
  prenom?: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom de famille est obligatoire.' })
  nom!: string;

  @IsString()
  @IsOptional()
  telephone?: string;

  /** Code PIN mobile à 4 chiffres (AGENT_TERRAIN). */
  @IsString()
  @IsOptional()
  @Matches(/^\d{4}$/, {
    message: 'Le code PIN doit contenir exactement 4 chiffres.',
  })
  code_pin?: string;

  @IsString()
  @IsOptional()
  sous_role?: string;

  @IsString()
  @IsOptional()
  dolibarr_tiers_id?: string;

  /** Type d'entité utilisé par le formulaire dédié Ministère. */
  @IsIn(['MINISTERE'])
  @IsOptional()
  type?: 'MINISTERE';

  @IsString()
  @IsOptional()
  nom_responsable?: string;

  @IsString()
  @IsOptional()
  contact?: string;

  @IsString()
  @IsOptional()
  adresse?: string;

  /** Conservés vides jusqu'au rattachement ultérieur d'un projet. */
  @IsString()
  @IsOptional()
  nom_projet?: string | null;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  regions?: string[];

  /** Nom du rôle attribué (`AGENT_TERRAIN`, …), alternative à `id_role`. */
  @IsString()
  @IsOptional()
  role?: string;

  @IsUUID(4, { message: "L'identifiant du rôle doit être un UUID valide." })
  @IsOptional()
  id_role?: string;

  @IsUUID(4, {
    message: "L'identifiant de l'organisation doit être un UUID valide.",
  })
  @IsOptional()
  id_organisation?: string | null;

  @IsEnum(AgentType, {
    message: "Type d'agent invalide (INTERNE, DISTRIBUTEUR).",
  })
  @IsOptional()
  type_agent?: AgentType;

  @IsUUID('all')
  @IsOptional()
  lot_produit_id?: string;

  @IsUUID('all')
  @IsOptional()
  lot_id?: string;
}