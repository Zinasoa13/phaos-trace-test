import * as ExcelJS from 'exceljs';
import { ExcelParserService } from '../src/modules/imports/excel-parser.service';
import { testCase } from './test-case';

describe('Module imports', () => {
  testCase('imports', 'analyse les colonnes françaises et valide une ligne conforme', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Produits');
    sheet.addRow([
      'Type de foyer',
      'Matériaux utilisés',
      'Modèles disponibles',
      'Masse du foyer',
      'Conformité',
    ]);
    sheet.addRow(['Foyer amélioré', 'Argile', 'Petit Modèle', '8 kg', 'CONFORME']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const resultat = await new ExcelParserService().mapperColonnes(buffer);

    expect(resultat.lignes_valides).toBe(1);
    expect(resultat.produits[0]).toMatchObject({
      type_foyer: 'Foyer amélioré',
      materiaux_utilises: 'Argile',
      modeles_disponibles: 'Petit Modèle',
      conformite: 'conforme',
    });
  });

  testCase('imports', 'signale les colonnes obligatoires absentes sans persister', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Produits');
    sheet.addRow(['Nom', 'Prix']);
    sheet.addRow(['Foyer', 25000]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const resultat = await new ExcelParserService().mapperColonnes(buffer);

    expect(resultat.lignes_valides).toBe(0);
    expect(resultat.lignes_invalides).toBe(1);
    expect(resultat.erreurs[0].erreurs[0]).toContain(
      'Aucune des 12 colonnes techniques attendues',
    );
  });
});
