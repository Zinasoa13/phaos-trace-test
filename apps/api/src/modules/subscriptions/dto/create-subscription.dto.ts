import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateSubscriptionDto {
  @IsUUID(4, { message: "L'identifiant de l'organisation doit être un UUID valide." })
  @IsNotEmpty({ message: "L'organisation est obligatoire." })
  organizationId: string;

  @IsUUID(4, { message: "L'identifiant du forfait doit être un UUID valide." })
  @IsNotEmpty({ message: 'Le forfait est obligatoire.' })
  planId: string;

  @IsDateString({}, { message: 'La date de début doit être au format ISO 8601.' })
  @IsOptional()
  startDate?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  durationMonths?: number;

  @IsBoolean()
  @IsOptional()
  autoRenew?: boolean;
}
