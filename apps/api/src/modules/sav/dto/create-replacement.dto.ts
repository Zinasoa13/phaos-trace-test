import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateReplacementDto {
  /** Produit à remplacer : identifiant, numéro de série ou code QR. */
  @ValidateIf((o: CreateReplacementDto) => !o.ancien_numero_serie)
  @IsUUID('4', {
    message: "L'identifiant du produit à remplacer est invalide.",
  })
  @IsNotEmpty({ message: 'Le produit à remplacer est obligatoire.' })
  ancien_produit_id?: string;

  @ValidateIf((o: CreateReplacementDto) => !o.ancien_produit_id)
  @IsString()
  @IsNotEmpty({
    message: 'Le numéro de série du produit à remplacer est obligatoire.',
  })
  ancien_numero_serie?: string;

  /** Produit neuf : identifiant, numéro de série ou code QR. */
  @ValidateIf((o: CreateReplacementDto) => !o.nouveau_numero_serie)
  @IsUUID('4', {
    message: "L'identifiant du produit de remplacement est invalide.",
  })
  @IsNotEmpty({ message: 'Le produit de remplacement est obligatoire.' })
  nouveau_produit_id?: string;

  @ValidateIf((o: CreateReplacementDto) => !o.nouveau_produit_id)
  @IsString()
  @IsNotEmpty({
    message: 'Le numéro de série du produit de remplacement est obligatoire.',
  })
  nouveau_numero_serie?: string;

  @IsIn(['MENAGE', 'ACHETEUR'], {
    message: 'Le type de bénéficiaire est invalide.',
  })
  type_beneficiaire!: 'MENAGE' | 'ACHETEUR';

  @ValidateIf((o: CreateReplacementDto) => o.type_beneficiaire === 'MENAGE')
  @IsUUID('4', { message: 'Le ménage (menage_id) doit être un UUID valide.' })
  menage_id?: string;

  @ValidateIf((o: CreateReplacementDto) => o.type_beneficiaire === 'ACHETEUR')
  @IsUUID('4', {
    message: "La vente de l'acheteur (vente_id) doit être un UUID valide.",
  })
  vente_id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Le motif du remplacement est obligatoire.' })
  motif!: string;

  /** Obligatoire si le produit est hors garantie (contrôlé par le serveur). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Le prix doit être un nombre.' })
  @Min(0, { message: 'Le prix ne peut pas être négatif.' })
  prix?: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsDateString()
  date_remplacement?: string;
}
