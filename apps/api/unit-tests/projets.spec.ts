import { ProjetsService } from '../src/modules/projets/projets.service';
import { testCase } from './test-case';

describe('Module projets', () => {
  testCase('projets', 'fournit le référentiel complet des 24 régions', () => {
    const service = new ProjetsService(
      null!,
      null!,
      null!,
      null!,
      null!,
      null!,
    );
    const regions = service.listerRegions();

    expect(regions).toHaveLength(24);
    expect(regions).toEqual(
      expect.arrayContaining([
        { nom: 'Analamanga', chefLieu: 'Antananarivo' },
        { nom: 'Atsinanana', chefLieu: 'Toamasina' },
      ]),
    );
  });
});
