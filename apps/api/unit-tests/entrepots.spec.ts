import { Entrepot } from '../src/modules/entrepots/entities/entrepot.entity';
import { testCase } from './test-case';

describe('Module entrepots', () => {
  testCase('entrepots', 'ajuste le stock en préservant le plancher zéro', async () => {
    const entrepot = Object.assign(new Entrepot(), {
      id: 'ent-1',
      nom: 'Dépôt central',
      stock_disponible: 4,
    });

    entrepot.ajusterStock(-3);

    expect(entrepot.stock_disponible).toBe(1);
    expect(() => entrepot.ajusterStock(-2)).toThrow(
      'Stock insuffisant dans l\'entrepôt "Dépôt central"',
    );
    expect(entrepot.stock_disponible).toBe(1);
  });
});
