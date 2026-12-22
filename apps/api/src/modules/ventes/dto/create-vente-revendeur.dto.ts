import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { MoyenPaiementVente } from '../entities/vente.entity';

export class CreateVenteRevendeurDto {
  /** Revendeur existant sélectionné : la vente lui est rattachée sans créer de compte. */
  @IsOptional()
  @IsUUID('4', { message: 'Identifiant de revendeur invalide.' })
  revendeur_id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom du revendeur est obligatoire.' })
  nom_acheteur!: string;

  @IsString()
  @IsNotEmpty({ message: 'Le numéro de téléphone du revendeur est obligatoire.' })
  telephone_acheteur!: string;

  @IsString()
  @IsNotEmpty({ message: "L'adresse (village / fokontany) est obligatoire." })
  adresse_village_fokontany!: string;

  @IsString()
  @IsNotEmpty({ message: 'La région du point de vente est obligatoire.' })
  @Matches(/\S/, { message: 'La région ne peut pas être vide.' })
  region!: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  produit_ids?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  numeros_serie?: string[];

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  prix_unitaire!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  montant_total?: number;

  @IsOptional()
  @IsEnum(MoyenPaiementVente)
  moyen_paiement?: MoyenPaiementVente;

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
  date_vente?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos_urls?: string[];

  @IsOptional()
  @IsString()
  facture_paiement_url?: string;
}
