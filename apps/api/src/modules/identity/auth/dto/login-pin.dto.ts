import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LoginPinDto {
  @IsString()
  @IsNotEmpty({ message: 'Le numéro de téléphone est obligatoire.' })
  telephone!: string;

  @IsString()
  @IsNotEmpty({ message: 'Le code PIN est obligatoire.' })
  code_pin!: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;
}
