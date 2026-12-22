import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class ActivateQrCodeDto {
  @IsOptional()
  @IsString()
  qr_code?: string;

  @IsOptional()
  @IsUUID()
  produit_id?: string;

  @IsString()
  @IsNotEmpty()
  numero_serie!: string;

  atLeastOneTarget(): boolean {
    return Boolean(this.qr_code?.trim() || this.produit_id?.trim());
  }
}
