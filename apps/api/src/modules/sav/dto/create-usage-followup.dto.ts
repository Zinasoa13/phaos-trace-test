import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  CategorieSuiviUsage,
  DetailIncidentSAV,
  DetailUtilisationSAV,
  TypeBeneficiaireSuivi,
} from '../entities/suivi-usage-sav.entity';

export class CreateUsageFollowupDto {
  @ValidateIf((o: CreateUsageFollowupDto) => !o.numero_serie)
  @IsUUID('4', { message: 'Le produit_id doit être un UUID valide.' })
  @IsNotEmpty({
    message: 'Un produit_id ou un numero_serie est obligatoire.',
  })
  produit_id?: string;

  @ValidateIf((o: CreateUsageFollowupDto) => !o.produit_id)
  @IsString()
  @IsNotEmpty({
    message: 'Un numero_serie ou un produit_id est obligatoire.',
  })
  numero_serie?: string;

  /** Ménage (bénéficiaire) ou acheteur simple (vente finale par revendeur). */
  @IsOptional()
  @IsEnum(TypeBeneficiaireSuivi, {
    message: 'type_beneficiaire doit être "MENAGE" ou "ACHETEUR".',
  })
  type_beneficiaire?: TypeBeneficiaireSuivi = TypeBeneficiaireSuivi.MENAGE;

  /** Ménage suivi : identifiant du bénéficiaire (recommandé). */
  @ValidateIf(
    (o: CreateUsageFollowupDto) =>
      (o.type_beneficiaire ?? TypeBeneficiaireSuivi.MENAGE) ===
        TypeBeneficiaireSuivi.MENAGE && !o.id_menage,
  )
  @IsUUID('4', { message: 'menage_id doit être un UUID valide.' })
  @IsNotEmpty({ message: 'Sélectionnez le ménage suivi.' })
  menage_id?: string;

  /** Acheteur suivi : identifiant de sa vente finale par revendeur. */
  @ValidateIf(
    (o: CreateUsageFollowupDto) =>
      o.type_beneficiaire === TypeBeneficiaireSuivi.ACHETEUR,
  )
  @IsUUID('4', { message: 'vente_id doit être un UUID valide.' })
  @IsNotEmpty({ message: "Sélectionnez l'acheteur suivi." })
  vente_id?: string;

  /** Ancien format (applications non mises à jour) : code ménage libre. */
  @IsOptional()
  @IsString()
  id_menage?: string;

  @IsOptional()
  @IsString()
  nom_menage?: string;

  @Type(() => Boolean)
  @IsBoolean()
  sensibilisation_realisee!: boolean;

  @IsEnum(CategorieSuiviUsage, {
    message: 'categorie_suivi doit être "utilisation" ou "incident".',
  })
  categorie_suivi!: CategorieSuiviUsage;

  @ValidateIf(
    (o: CreateUsageFollowupDto) =>
      o.categorie_suivi === CategorieSuiviUsage.UTILISATION,
  )
  @IsEnum(DetailUtilisationSAV, {
    message:
      'detail_utilisation invalide (mauvaises_pratiques, jamais_utilise, utilise_regulierement_partiellement).',
  })
  @IsNotEmpty({
    message:
      'detail_utilisation est obligatoire lorsque categorie_suivi = "utilisation".',
  })
  detail_utilisation?: DetailUtilisationSAV;

  @ValidateIf(
    (o: CreateUsageFollowupDto) =>
      o.categorie_suivi === CategorieSuiviUsage.INCIDENT,
  )
  @IsEnum(DetailIncidentSAV, {
    message:
      'detail_incident invalide (casse, defaut_fabrication, inadaptation_marmites_locales, poignee_desserree, allumage_difficile).',
  })
  @IsNotEmpty({
    message:
      'detail_incident est obligatoire lorsque categorie_suivi = "incident".',
  })
  detail_incident?: DetailIncidentSAV;

  @Type(() => Number)
  @IsInt({ message: 'satisfaction_etoiles doit être un entier.' })
  @Min(1, { message: 'satisfaction_etoiles doit être compris entre 1 et 5.' })
  @Max(5, { message: 'satisfaction_etoiles doit être compris entre 1 et 5.' })
  satisfaction_etoiles!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsOptional()
  @IsDateString()
  date_suivi?: string;
}
