import { IsArray, IsString, IsOptional } from 'class-validator';

/**
 * DTO de validation pour l'activation en masse de QR codes (Tâche 4.4).
 * Accepte `listeIds`, `codeQrIds` ou `ids`.
 */
export class ActivateBatchDto {
  /** Liste des identifiants (UUID ou code textuel) de QR codes */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  listeIds?: string[];

  /** Alias alternatif codeQrIds */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  codeQrIds?: string[];

  /** Alias alternatif ids */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ids?: string[];

  /**
   * Retourne la liste unifiée et dédoublonnée des identifiants non vides.
   */
  getIds(): string[] {
    const raw = this.listeIds || this.codeQrIds || this.ids || [];
    return [
      ...new Set(
        raw
          .map((id) => String(id ?? '').trim())
          .filter((id) => id.length > 0),
      ),
    ];
  }
}
