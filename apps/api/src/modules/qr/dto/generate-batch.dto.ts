import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * Corps de la requête `POST /api/v1/qrcodes/generate-batch`.
 *
 * Contient la liste des numéros de série des équipements pour lesquels
 * un QR code doit être généré, stocké et persisté.
 */
export class GenerateBatchDto {
  @IsArray({
    message: 'Le champ "qrcodes" doit être un tableau de numéros de série.',
  })
  @ArrayNotEmpty({
    message: 'La liste des numéros de série doit contenir au moins un QR code.',
  })
  @ArrayMaxSize(10000, {
    message: 'Le batch est limité à 10 000 QR codes par requête.',
  })
  @IsString({ each: true })
  @IsNotEmpty({ each: true, message: 'Les numéros de série ne peuvent pas être vides.' })
  qrcodes!: string[];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  reference_lot?: string;
}
