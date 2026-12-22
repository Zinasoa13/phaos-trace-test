import { Injectable } from '@nestjs/common';
import { PasswordHashService } from './password-hash.service';

/**
 * Service de compatibilité / délégation vers PasswordHashService
 */
@Injectable()
export class PasswordHasherService {
  constructor(private readonly passwordHashService: PasswordHashService) {}

  async hash(plainText: string): Promise<string> {
    return this.passwordHashService.hacherMotDePasse(plainText);
  }

  async compare(hash: string, plainText: string): Promise<boolean> {
    return this.passwordHashService.verifierMotDePasse(plainText, hash);
  }
}
