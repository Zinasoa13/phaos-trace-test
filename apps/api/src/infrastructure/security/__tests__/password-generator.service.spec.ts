import { PasswordGeneratorService } from '../password-generator.service';

describe('PasswordGeneratorService', () => {
  let generator: PasswordGeneratorService;

  beforeEach(() => {
    generator = new PasswordGeneratorService();
  });

  describe('Longueur et configuration', () => {
    it('devrait générer un mot de passe avec la longueur demandée (>= 12)', () => {
      const pwd12 = generator.genererMotDePasse({ length: 12 });
      const pwd20 = generator.genererMotDePasse({ length: 20 });
      const pwdDefaut = generator.genererMotDePasse();

      expect(pwd12.length).toBe(12);
      expect(pwd20.length).toBe(20);
      expect(pwdDefaut.length).toBe(16);
    });

    it('devrait forcer un minimum de 12 caractères même si une longueur inférieure est demandée', () => {
      const pwd = generator.genererMotDePasse({ length: 8 });
      expect(pwd.length).toBe(12);
    });

    it('devrait fonctionner avec l\'alias generate()', () => {
      const pwd = generator.generate(14);
      expect(pwd.length).toBe(14);
    });
  });

  describe('Classes de caractères et entropie', () => {
    it('devrait contenir au moins un caractère de chacune des 4 classes (majuscules, minuscules, chiffres, spéciaux)', () => {
      // Tester sur 50 générations pour garantir la fiabilité
      for (let i = 0; i < 50; i++) {
        const pwd = generator.genererMotDePasse({ length: 16 });

        const hasUpper = /[A-Z]/.test(pwd);
        const hasLower = /[a-z]/.test(pwd);
        const hasNumber = /[0-9]/.test(pwd);
        const hasSpecial = /[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/.test(pwd);

        expect(hasUpper).toBe(true);
        expect(hasLower).toBe(true);
        expect(hasNumber).toBe(true);
        expect(hasSpecial).toBe(true);
      }
    });

    it('devrait produire des mots de passe uniques et aléatoires à chaque appel (haute entropie)', () => {
      const set = new Set<string>();
      const iterations = 100;

      for (let i = 0; i < iterations; i++) {
        const pwd = generator.genererMotDePasse({ length: 16 });
        set.add(pwd);
      }

      // Aucun doublon sur 100 générations
      expect(set.size).toBe(iterations);
    });

    it('devrait lever une erreur si aucune classe de caractères n\'est sélectionnée', () => {
      expect(() => {
        generator.genererMotDePasse({
          includeUppercase: false,
          includeLowercase: false,
          includeNumbers: false,
          includeSpecialChars: false,
        });
      }).toThrow('Au moins une classe de caractères doit être activée.');
    });
  });
});
