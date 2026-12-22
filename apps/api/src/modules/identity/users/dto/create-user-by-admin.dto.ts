import {
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { AgentType } from '../../../../common/enums';

/**
 * DTO utilisé par le Superadmin pour créer un compte utilisateur.
 * Le mot de passe temporaire est auto-généré par le serveur et retourné
 * une seule fois dans la réponse HTTP 201 — il n'est jamais stocké en clair.
 */
export class CreateUserByAdminDto {
  /** Nom d'utilisateur unique (optionnel si téléphone fourni pour Agent terrain) */
  @IsOptional()
  @IsString()
  @Length(3, 50, {
    message: "Le nom d'utilisateur doit contenir entre 3 et 50 caractères.",
  })
  nom_utilisateur?: string;

  /** Adresse email principale de l'utilisateur (optionnelle si téléphone fourni pour Agent terrain) */
  @IsOptional()
  @IsEmail({}, { message: 'Adresse email invalide.' })
  email?: string;

  /**
   * Prénoms de l'utilisateur (contrat français AGENT_TERRAIN).
   * `prenom` reste accepté pour les formulaires des autres rôles.
   */
  @IsString()
  @IsOptional()
  prenoms?: string;

  /** Prénom de l'utilisateur (alias historique accepté). */
  @IsString()
  @IsOptional()
  prenom?: string;

  /** Nom de famille de l'utilisateur */
  @IsString()
  @IsNotEmpty({ message: 'Le nom de famille est obligatoire.' })
  nom!: string;

  /**
   * Nom du rôle attribué (`AGENT_TERRAIN`, `MINISTERE`, …).
   * Permet au Superadmin de créer un Agent terrain sans connaître l'UUID interne.
   */
  @IsString()
  @IsOptional()
  role?: string;

  /** UUID du rôle attribué (alternative à `role` pour les autres profils). */
  @IsUUID(4, { message: "L'identifiant du rôle doit être un UUID valide." })
  @IsOptional()
  id_role?: string;

  /** Numéro de téléphone normalisé (authentification PIN mobile) */
  @IsString()
  @IsOptional()
  telephone?: string;

  /** Code PIN mobile à 4 chiffres (stocké uniquement sous forme de hash) */
  @IsString()
  @IsOptional()
  @Matches(/^\d{4}$/, {
    message: 'Le code PIN doit contenir exactement 4 chiffres.',
  })
  code_pin?: string;

  /** Adresse du responsable (siège social de l'entreprise le cas échéant) */
  @IsString()
  @IsOptional()
  adresse?: string;

  /** Sous-rôle fonctionnel (optionnel) */
  @IsString()
  @IsOptional()
  sous_role?: string;

  /** UUID de l'organisation de rattachement (optionnel) */
  @IsUUID(4, {
    message: "L'identifiant de l'organisation doit être un UUID valide.",
  })
  @IsOptional()
  id_organisation?: string | null;

  /**
   * Projets portés par un compte Ministère.
   * Pour les autres rôles, ce champ est ignoré.
   */
  @IsArray()
  @IsUUID('all', { each: true, message: 'Chaque projet doit être un UUID valide.' })
  @IsOptional()
  projet_ids?: string[];

  /** Sous-type d'agent terrain (automatiquement INTERNE si non fourni). */
  @IsEnum(AgentType, {
    message: "Type d'agent invalide (INTERNE, DISTRIBUTEUR).",
  })
  @IsOptional()
  type_agent?: AgentType;

  /** ID du tiers Dolibarr à associer (si déjà connu) */
  @IsString()
  @IsOptional()
  dolibarr_tiers_id?: string;

  @IsUUID('all')
  @IsOptional()
  lot_produit_id?: string;

  @IsUUID('all')
  @IsOptional()
  lot_id?: string;

  // ---- Champs de synchronisation Dolibarr (optionnels) ----
  // Si fournis, le service créera automatiquement un Tiers dans Dolibarr.

  /** Raison sociale / nom du tiers à créer dans Dolibarr */
  @IsString()
  @IsOptional()
  nom_tiers?: string;

  /** Type de tiers Dolibarr : 'client' | 'fournisseur' | 'prospect' */
  @IsString()
  @IsOptional()
  type_client?: string;

  /** Code postal du tiers */
  @IsString()
  @IsOptional()
  code_postal?: string;

  /** Ville du tiers */
  @IsString()
  @IsOptional()
  ville?: string;

  /** Email du tiers (peut différer de l'email utilisateur) */
  @IsEmail({}, { message: 'Email du tiers invalide.' })
  @IsOptional()
  email_tiers?: string;

  /** Téléphone du tiers */
  @IsString()
  @IsOptional()
  telephone_tiers?: string;
}