import { getMetadataArgsStorage } from 'typeorm';
import { Beneficiaire } from '../src/modules/beneficiaires/entities/beneficiaire.entity';
import { testCase } from './test-case';

describe('Module beneficiaires', () => {
  testCase('beneficiaires', 'relie le ménage à son projet et à sa distribution', () => {
    const relations = getMetadataArgsStorage().relations.filter(
      (relation) => relation.target === Beneficiaire,
    );
    const joinColumns = getMetadataArgsStorage().joinColumns.filter(
      (joinColumn) => joinColumn.target === Beneficiaire,
    );

    expect(relations.map((relation) => relation.propertyName)).toEqual(
      expect.arrayContaining(['projet', 'distribution']),
    );
    expect(joinColumns.map((joinColumn) => joinColumn.name)).toEqual(
      expect.arrayContaining(['projet_id', 'distribution_id']),
    );
  });

  testCase('beneficiaires', 'expose des statuts explicites de validation d’achat', () => {
    expect(Beneficiaire).toBeDefined();
    const menage = new Beneficiaire();
    menage.achat_validee = false;
    menage.numero_serie = 'MEN-001';

    expect(menage.achat_validee).toBe(false);
    expect(menage.numero_serie).toBe('MEN-001');
  });
});
