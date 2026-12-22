import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import * as argon2 from 'argon2';

/**
 * Service de hachage et de vérification de mots de passe.
 *
 * Utilise principalement bcrypt avec un coût de salage (salt rounds) configuré à 10 ou 12,
 * tout en supportant la rétrocompatibilité (détection de hash Argon2id) pour les comptes existants
 * (comme le SuperAdmin provisionné lors du seed).
 */
@Injectable()
export class PasswordHashService {
  private readonly logger = new Logger(PasswordHashService.name);
  private readonly saltRounds: number = 12;

  constructor() {
    // Le mot de passe en clair ne sera jamais logué
  }

  /**
   * Hache un mot de passe en clair avec l'algorithme bcrypt (format standard $2b$...)
   * @param motDePasseClair Mot de passe en clair à hacher
   * @returns Empreinte cryptographique bcrypt ($2b$...)
   */
  async hacherMotDePasse(motDePasseClair: string): Promise<string> {
    if (!motDePasseClair) {
      throw new Error('Le mot de passe en clair ne peut pas être vide.');
    }
    return bcrypt.hash(motDePasseClair, this.saltRounds);
  }

  /**
   * Méthode de comparaison sécurisée résistante aux attaques par analyse temporelle.
   * Valide le mot de passe en clair par rapport au hash stocké.
   * Détecte si le hash est un bcrypt ($2a$, $2b$, $2y$) ou un argon2 ($argon2id$, etc.).
   *
   * @param clair Mot de passe soumis en clair
   * @param hash Empreinte cryptographique stockée en base
   * @returns true si le mot de passe correspond, false sinon
   */
  async verifierMotDePasse(clair: string, hash: string): Promise<boolean> {
    if (!clair || !hash) {
      return false;
    }

    try {
      // Détection du format bcrypt ($2a$, $2b$, $2y$)
      if (this.isBcryptHash(hash)) {
        return await bcrypt.compare(clair, hash);
      }

      // Rétrocompatibilité avec Argon2id si hash commence par $argon2
      if (hash.startsWith('$argon2')) {
        return await argon2.verify(hash, clair);
      }

      // Fallback bcrypt si préfixe indéterminé
      return await bcrypt.compare(clair, hash);
    } catch (error: any) {
      this.logger.error(`Erreur lors de la vérification de mot de passe: ${error.message}`);
      return false;
    }
  }

  /**
   * Méthodes alias pour compatibilité
   */
  async hash(plainText: string): Promise<string> {
    return this.hacherMotDePasse(plainText);
  }

  async compare(hash: string, plainText: string): Promise<boolean> {
    return this.verifierMotDePasse(plainText, hash);
  }

  /**
   * Vérifie si une chaîne correspond à la structure d'un hash bcrypt standard ($2a$, $2b$, $2y$)
   */
  isBcryptHash(hash: string): boolean {
    const bcryptRegex = /^\$2[aby]\$[0-9]{2}\$[A-Za-z0-9./]{53}$/;
    return bcryptRegex.test(hash);
  }
}
