import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateFeatureDto {
  @IsString()
  @IsNotEmpty({ message: 'Le code de la fonctionnalité est obligatoire.' })
  code: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom de la fonctionnalité est obligatoire.' })
  name: string;

  @IsString()
  @IsOptional()
  description?: string;
}
