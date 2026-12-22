import {
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateMinistereDto {
  @IsIn(['MINISTERE'])
  type!: 'MINISTERE';

  @IsString()
  @IsNotEmpty({ message: 'Le nom du Ministère est obligatoire.' })
  nom!: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom du responsable est obligatoire.' })
  nom_responsable!: string;

  @IsString()
  @IsNotEmpty({ message: 'Le contact est obligatoire.' })
  contact!: string;

  @IsString()
  @IsNotEmpty({ message: "L'adresse est obligatoire." })
  adresse!: string;

  @IsEmail({}, { message: 'Adresse email invalide.' })
  email!: string;

  @IsString()
  @IsOptional()
  dolibarr_tiers_id?: string;

  @IsString()
  @IsOptional()
  nom_projet?: string | null;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  regions?: string[];
}
