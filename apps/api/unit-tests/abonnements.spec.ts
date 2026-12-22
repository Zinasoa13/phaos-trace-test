import {
  calculerDateExpirationAbonnement,
  calculerPourcentageRestantAbonnement,
  estAbonnementActifEtValide,
  StatutAbonnement,
} from '../src/modules/abonnements/enums/statut-abonnement.enum';
import { testCase } from './test-case';

describe('Module abonnements', () => {
  testCase('abonnements', 'calcule une expiration et la validité restante', () => {
    const debut = new Date('2026-01-01T00:00:00.000Z');
    const expiration = calculerDateExpirationAbonnement(debut, 30);

    expect(expiration.toISOString()).toBe('2026-01-31T00:00:00.000Z');
    expect(
      calculerPourcentageRestantAbonnement(
        debut,
        expiration,
        new Date('2026-01-16T00:00:00.000Z'),
      ),
    ).toBe(50);
    expect(
      estAbonnementActifEtValide(
        StatutAbonnement.ACTIF,
        expiration,
        new Date('2026-01-30T00:00:00.000Z'),
      ),
    ).toBe(true);
  });

  testCase('abonnements', 'refuse un abonnement expiré ou suspendu', () => {
    const expiration = new Date('2026-01-31T00:00:00.000Z');
    const dateApresExpiration = new Date('2026-02-01T00:00:00.000Z');

    expect(
      estAbonnementActifEtValide(
        StatutAbonnement.ACTIF,
        expiration,
        dateApresExpiration,
      ),
    ).toBe(false);
    expect(
      estAbonnementActifEtValide(
        StatutAbonnement.SUSPENDU,
        expiration,
        new Date('2026-01-15T00:00:00.000Z'),
      ),
    ).toBe(false);
  });
});
