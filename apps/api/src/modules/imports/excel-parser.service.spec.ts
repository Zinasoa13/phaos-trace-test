import * as ExcelJS from 'exceljs';
import { ExcelParserService } from './excel-parser.service';

const HEADERS_TECHNIQUES = [
  'Type de foyer',
  'Matériaux utilisés',
  'Modèles disponibles',
  'Masse du foyer',
  'Dimensions principales',
  'Performance – bois de feu',
  'Performance – charbon de bois',
  'Durabilité',
  'Capacité de production par atelier',
  'Capacité totale de production',
  'Capacité de stockage',
  'Conformité',
];

describe('ExcelParserService product columns', () => {
  it('parses the 12 technical fields without requiring generated or commercial columns', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Produits');
    sheet.addRow(HEADERS_TECHNIQUES);
    sheet.addRow([
      'Foyer amélioré',
      'Argile et métal',
      'Modèle A',
      'Environ 8 kg',
      '30 x 40 x 50 cm',
      'Rendement : 32 % ; Économie en combustible : 65 à 75 %',
      'Rendement : 34 %',
      '3 à 5 ans',
      '20 foyers / mois',
      '200 foyers / an',
      'Capacité : 500 unités',
      'CONFORME',
    ]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await new ExcelParserService().mapperColonnes(buffer);

    expect(result.lignes_valides).toBe(1);
    expect(result.lignes_invalides).toBe(0);
    expect(result.produits[0]).toMatchObject({
      type_foyer: 'Foyer amélioré',
      materiaux_utilises: 'Argile et métal',
      modeles_disponibles: 'Modèle A',
      masse_foyer: 'Environ 8 kg',
      masse: 8,
      dimensions_principales: '30 x 40 x 50 cm',
      performance_bois_de_feu:
        'Rendement : 32 % ; Économie en combustible : 65 à 75 %',
      performance_charbon_de_bois: 'Rendement : 34 %',
      durabilite: '3 à 5 ans',
      capacite_de_production_par_atelier: '20 foyers / mois',
      capacite_totale_de_production: '200 foyers / an',
      capacite_de_stockage: 'Capacité : 500 unités',
      conformite: 'conforme',
      numero_serie: '',
      unites: 1,
    });
  });

  it('tolerates casing, accent and hyphen variants in supported headers', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Produits');
    sheet.addRow([
      'TYPE DE FOYER',
      'Materiaux utilises',
      'Modeles disponibles',
      'Performance-bois de feu',
      'Performance — charbon de bois',
      'Conformité',
    ]);
    sheet.addRow([
      'Foyer',
      'Argile',
      'Modèle B',
      '32 %',
      '34 %',
      'NON CONFORME',
    ]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await new ExcelParserService().mapperColonnes(buffer);

    expect(result.lignes_valides).toBe(1);
    expect(result.produits[0]).toMatchObject({
      performance_bois_de_feu: '32 %',
      performance_charbon_de_bois: '34 %',
      conformite: 'non_conforme',
    });
  });

  it('does not recognize legacy serial, price or product headings', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Produits');
    sheet.addRow([
      'Modèle',
      'Combustible',
      'Catégorie',
      'Unités',
      'Prix indicatif',
      'Conformité',
    ]);
    sheet.addRow([
      'Foyer amélioré',
      'Bois',
      'Foyer',
      2,
      25000,
      'CONFORME',
    ]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await new ExcelParserService().mapperColonnes(buffer);

    expect(result.lignes_valides).toBe(0);
    expect(result.lignes_invalides).toBe(1);
    expect(result.erreurs[0].erreurs).toEqual(
      expect.arrayContaining([
        'Champ obligatoire manquant ou vide : "type_foyer"',
        'Champ obligatoire manquant ou vide : "materiaux_utilises"',
        'Champ obligatoire manquant ou vide : "modeles_disponibles"',
      ]),
    );
  });

  it('rejects a row with an unrecognized conformity value', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Produits');
    sheet.addRow([
      'Type de foyer',
      'Matériaux utilisés',
      'Modèles disponibles',
      'Conformité',
    ]);
    sheet.addRow(['Foyer', 'Argile', 'Modèle C', 'À vérifier']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const result = await new ExcelParserService().mapperColonnes(buffer);

    expect(result.lignes_valides).toBe(0);
    expect(result.lignes_invalides).toBe(1);
    expect(result.erreurs[0].erreurs[0]).toContain(
      'Valeur invalide pour "Conformité"',
    );
  });
});
