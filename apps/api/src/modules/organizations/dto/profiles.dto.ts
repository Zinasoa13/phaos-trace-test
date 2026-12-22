import { IsOptional, IsString, IsNumber } from 'class-validator';

export class CreateCompanyProfileDto {
  @IsString()
  @IsOptional()
  taxId?: string;

  @IsString()
  @IsOptional()
  registrationNumber?: string;

  @IsString()
  @IsOptional()
  industrySector?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsOptional()
  metadata?: Record<string, any>;
}

export class CreateMinistryProfileDto {
  @IsString()
  @IsOptional()
  jurisdiction?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  accreditationCode?: string;

  @IsOptional()
  metadata?: Record<string, any>;
}

export class CreateDonorProfileDto {
  @IsString()
  @IsOptional()
  fundingFocus?: string;

  @IsString()
  @IsOptional()
  countryOfOrigin?: string;

  @IsNumber()
  @IsOptional()
  totalCommittedFunding?: number;

  @IsOptional()
  metadata?: Record<string, any>;
}
