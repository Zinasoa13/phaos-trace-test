import { IsInt, IsNotEmpty, Min } from 'class-validator';

export class RenewSubscriptionDto {
  @IsInt()
  @Min(1, { message: 'La durée de renouvellement doit être au moins de 1 mois.' })
  @IsNotEmpty({ message: 'La durée en mois est requise pour le renouvellement.' })
  durationMonths: number;
}
