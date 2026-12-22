import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CreateCompanyProfileDto,
  CreateMinistryProfileDto,
  CreateDonorProfileDto,
} from './profiles.dto';

export class UpdateOrganizationDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsEmail({}, { message: 'Adresse email invalide.' })
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  formeJuridique?: string;

  @IsString()
  @IsOptional()
  activite?: string;

  @IsString()
  @IsOptional()
  responsableNom?: string;

  @IsString()
  @IsOptional()
  contactResponsable?: string;

  @IsString()
  @IsOptional()
  dolibarrTiersId?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  /**
   * Liste exacte des projets portés par un compte Ministère/Bailleur.
   * Les projets non listés sont détachés de l'organisation.
   */
  @IsArray()
  @IsUUID('all', { each: true })
  @IsOptional()
  projet_ids?: string[];

  /**
   * Liste exacte des lots de produits rattachés à l'entreprise.
   * Les lots non listés restent inchangés ; les lots listés sont réaffectés
   * à l'entreprise courante.
   */
  @IsArray()
  @IsUUID('all', { each: true })
  @IsOptional()
  lot_produit_ids?: string[];

  @ValidateNested()
  @Type(() => CreateCompanyProfileDto)
  @IsOptional()
  companyProfile?: CreateCompanyProfileDto;

  @ValidateNested()
  @Type(() => CreateMinistryProfileDto)
  @IsOptional()
  ministryProfile?: CreateMinistryProfileDto;

  @ValidateNested()
  @Type(() => CreateDonorProfileDto)
  @IsOptional()
  donorProfile?: CreateDonorProfileDto;
}
