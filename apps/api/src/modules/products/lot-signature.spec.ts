import { calculerSignatureCaracteristiques } from './lot-signature';

describe('calculerSignatureCaracteristiques', () => {
  it('retourne une signature SHA-256 qui tient dans varchar(255)', () => {
    const signature = calculerSignatureCaracteristiques([
      'Type de foyer '.repeat(100),
      'Matériaux '.repeat(100),
      'Modèle '.repeat(100),
      'Dimensions '.repeat(100),
    ]);

    expect(signature).toMatch(/^[a-f0-9]{64}$/);
    expect(signature.length).toBeLessThanOrEqual(255);
  });
});
