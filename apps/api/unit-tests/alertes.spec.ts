import { Alerte } from '../src/modules/alertes/entities/alerte.entity';
import { testCase } from './test-case';

describe('Module alertes', () => {
  testCase('alertes', 'clôture une alerte en conservant les données d’arbitrage', () => {
    const alerte = new Alerte();
    alerte.metadata = { origine: 'incident' };
    const dateResolution = new Date('2026-04-12T10:00:00.000Z');

    alerte.marquerCommeTraite({
      procesVerbal: 'PV-42',
      traitePar: 'superadmin-1',
      dateResolution,
    });

    expect(alerte.statut).toBe('resolue');
    expect(alerte.date_resolution).toBe(dateResolution);
    expect(alerte.metadata).toMatchObject({
      origine: 'incident',
      statutArbitrage: 'REGULARISE',
      procesVerbalRegularisation: 'PV-42',
      traitePar: 'superadmin-1',
    });
  });
});
