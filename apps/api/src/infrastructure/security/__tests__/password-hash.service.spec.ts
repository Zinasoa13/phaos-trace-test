import { PasswordHashService } from '../password-hash.service';
import * as argon2 from 'argon2';

describe('PasswordHashService', () => {
  let hashService: PasswordHashService;

  beforeEach(() => {
    hashService = new PasswordHashService();
  });

  describe('Hachage bcrypt', () => {
    it('devrait générer un hash conforme au format standard bcrypt ($2b$...)', async () => {
      const motDePasse = 'PhaosSecure2026!@#';
      const hash = await hashService.hacherMotDePasse(motDePasse);

      expect(hash).toBeDefined();
      expect(typeof hash).toBe('string');
      // Vérification préfixe $2b$ avec 12 rounds
      expect(hash.startsWith('$2b$12$')).toBe(true);
      expect(hashService.isBcryptHash(hash)).toBe(true);
    });

    it('ne devrait jamais produire le même hash pour un même mot de passe (salage aléatoire)', async () => {
      const motDePasse = 'IdentiquePassword123!';
      const hash1 = await hashService.hacherMotDePasse(motDePasse);
      const hash2 = await hashService.hacherMotDePasse(motDePasse);

      expect(hash1).not.toBe(hash2);
    });

    it('devrait lever une erreur si le mot de passe en clair est vide', async () => {
      await expect(hashService.hacherMotDePasse('')).rejects.toThrow(
        'Le mot de passe en clair ne peut pas être vide.',
      );
    });
  });

  describe('Vérification sécurisée verifierMotDePasse', () => {
    it('devrait valider correctement le bon mot de passe avec un hash bcrypt', async () => {
      const motDePasse = 'MonMotDePasseTresSecret99!';
      const hash = await hashService.hacherMotDePasse(motDePasse);

      const valide = await hashService.verifierMotDePasse(motDePasse, hash);
      expect(valide).toBe(true);
    });

    it('devrait rejeter tout mot de passe erroné avec un hash bcrypt', async () => {
      const motDePasse = 'MotDePasseCorrect#2026';
      const hash = await hashService.hacherMotDePasse(motDePasse);

      const invalide1 = await hashService.verifierMotDePasse('MauvaisMotDePasse', hash);
      const invalide2 = await hashService.verifierMotDePasse('MotDePasseCorrect#2027', hash);
      const invalide3 = await hashService.verifierMotDePasse('motdepassecorrect#2026', hash);

      expect(invalide1).toBe(false);
      expect(invalide2).toBe(false);
      expect(invalide3).toBe(false);
    });

    it('devrait retourner false pour des paramètres vides ou invalides', async () => {
      const res1 = await hashService.verifierMotDePasse('', 'somehash');
      const res2 = await hashService.verifierMotDePasse('somepassword', '');
      const res3 = await hashService.verifierMotDePasse('test', 'not-a-valid-hash');

      expect(res1).toBe(false);
      expect(res2).toBe(false);
      expect(res3).toBe(false);
    });

    it('devrait supporter la rétrocompatibilité avec les hashs Argon2id existants', async () => {
      const motDePasse = 'SuperAdminPhaos2026!';
      const argonHash = await argon2.hash(motDePasse, { type: argon2.argon2id });

      const valide = await hashService.verifierMotDePasse(motDePasse, argonHash);
      const invalide = await hashService.verifierMotDePasse('MauvaisMotDePasse', argonHash);

      expect(valide).toBe(true);
      expect(invalide).toBe(false);
    });
  });

  describe('Impossibilité de réversibilité', () => {
    it('le hash ne doit pas contenir le mot de passe en clair', async () => {
      const motDePasse = 'ClairInconnu987!$';
      const hash = await hashService.hacherMotDePasse(motDePasse);

      expect(hash.includes(motDePasse)).toBe(false);
    });
  });
});
