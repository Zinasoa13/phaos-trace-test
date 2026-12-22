import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

export class UpdateRevendeurDto {
  @IsString()
  @IsOptional()
  nom?: string;

  @IsString()
  @IsOptional()
  prenoms?: string;

  @IsEmail({}, { message: 'Adresse email invalide.' })
  @IsOptional()
  email?: string;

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
  @Matches(/^\d{6}$/, {
    message: 'Le code PIN du revendeur doit contenir exactement 6 chiffres.',
  })
  @IsOptional()
  code_pin?: string;
}
