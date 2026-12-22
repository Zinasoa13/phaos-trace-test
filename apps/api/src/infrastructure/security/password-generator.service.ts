import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

export interface PasswordGeneratorOptions {
  length?: number;
  includeUppercase?: boolean;
  includeLowercase?: boolean;
  includeNumbers?: boolean;
  includeSpecialChars?: boolean;
}

/**
 * Service utilitaire de génération de mots de passe temporaires aléatoires
 * à haute entropie utilisant un générateur pseudo-aléatoire cryptographiquement sûr (CSPRNG).
 */
@Injectable()
export class PasswordGeneratorService {
  private static readonly UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  private static readonly LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
  private static readonly NUMBERS = '0123456789';
  private static readonly SPECIAL_CHARS = '!@#$%^&*()_+-=[]{}|;:,.<>?';

  /**
   * Génère un mot de passe aléatoire hautement sécurisé
   * @param options Options de génération (longueur minimale par défaut: 16 caractères)
   * @returns Mot de passe temporaire généré
   */
  genererMotDePasse(options: PasswordGeneratorOptions = {}): string {
    const length = Math.max(12, options.length ?? 16);
    const includeUpper = options.includeUppercase ?? true;
    const includeLower = options.includeLowercase ?? true;
    const includeNumbers = options.includeNumbers ?? true;
    const includeSpecial = options.includeSpecialChars ?? true;

    if (!includeUpper && !includeLower && !includeNumbers && !includeSpecial) {
      throw new Error('Au moins une classe de caractères doit être activée.');
    }

    const pools: string[] = [];
    const guaranteedChars: string[] = [];

    // Garantir au moins un caractère de chaque classe sélectionnée
    if (includeUpper) {
      pools.push(PasswordGeneratorService.UPPERCASE);
      guaranteedChars.push(this.getRandomChar(PasswordGeneratorService.UPPERCASE));
    }
    if (includeLower) {
      pools.push(PasswordGeneratorService.LOWERCASE);
      guaranteedChars.push(this.getRandomChar(PasswordGeneratorService.LOWERCASE));
    }
    if (includeNumbers) {
      pools.push(PasswordGeneratorService.NUMBERS);
      guaranteedChars.push(this.getRandomChar(PasswordGeneratorService.NUMBERS));
    }
    if (includeSpecial) {
      pools.push(PasswordGeneratorService.SPECIAL_CHARS);
      guaranteedChars.push(this.getRandomChar(PasswordGeneratorService.SPECIAL_CHARS));
    }

    const allChars = pools.join('');
    const remainingLength = length - guaranteedChars.length;
    const passwordChars: string[] = [...guaranteedChars];

    // Compléter avec des caractères aléatoires tirés du pool global
    for (let i = 0; i < remainingLength; i++) {
      passwordChars.push(this.getRandomChar(allChars));
    }

    // Mélange cryptographiquement robuste (Fisher-Yates via crypto.randomInt)
    return this.shuffle(passwordChars).join('');
  }

  /**
   * Alias de commodité pour genererMotDePasse
   */
  generate(length = 16): string {
    return this.genererMotDePasse({ length });
  }

  /**
   * Sélectionne un caractère aléatoire de façon cryptographique
   */
  private getRandomChar(charset: string): string {
    const randomIndex = crypto.randomInt(0, charset.length);
    return charset.charAt(randomIndex);
  }

  /**
   * Mélange un tableau de caractères avec l'algorithme Fisher-Yates et randomInt
   */
  private shuffle(array: string[]): string[] {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}
