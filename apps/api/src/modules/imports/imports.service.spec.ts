jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
}));
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: {},
}));

import { DataSource, Repository } from 'typeorm';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { Produit } from '../products/entities/produit.entity';
import { ControleConformiteService } from './controle-conformite.service';
import { ImportsService } from './imports.service';
import { ProduitParseDto } from './dto/produit-parse.dto';
import { SerialLotGeneratorService } from './serial-lot-generator.service';

describe('ImportsService product preview identifiers', () => {
  it('creates short, model-specific serials and shared lot codes in the draft', async () => {
    const compteurs = new Map<string, { serie: number; lot: number }>();
    const dataSource = {
      query: jest.fn(
        async (
          _query: string,
          [codeModele, nombreSeries, nombreLots]: [string, number, number],
        ) => {
          const compteur = compteurs.get(codeModele) ?? { serie: 0, lot: 0 };
          compteur.serie += nombreSeries;
          compteur.lot += nombreLots;
          compteurs.set(codeModele, compteur);
          return [
            {
              compteur_serie: String(compteur.serie),
              compteur_lot: String(compteur.lot),
            },
          ];
        },
      ),
    } as unknown as DataSource;
    const serialLotGenerator = new SerialLotGeneratorService(
      {} as Repository<LotProduit>,
      {} as Repository<Produit>,
      dataSource,
    );
    const lignes = [
      creerLigne('Petit Modèle'),
      creerLigne('Petit Modèle'),
      creerLigne('Moyen Modèle'),
    ];
    const service = Object.assign(
      Object.create(ImportsService.prototype) as ImportsService,
      {
        logger: { log: jest.fn() },
        excelParserService: {
          mapperColonnes: jest.fn().mockResolvedValue({
            produits: lignes,
            total_lignes: lignes.length,
            lignes_valides: lignes.length,
            lignes_invalides: 0,
            erreurs: [],
          }),
        },
        serialLotGeneratorService: serialLotGenerator,
        controleConformiteService: new ControleConformiteService(),
      },
    );

    const apercu = await service.previsualiserImportProduits(
      'produits.xlsx',
      Buffer.from('fichier'),
    );

    expect(apercu.produits.map(({ numero_serie }) => numero_serie)).toEqual([
      'PM01',
      'PM02',
      'MM01',
    ]);
    expect(apercu.produits.map(({ numero_lot }) => numero_lot)).toEqual([
      'LOT-PM-01',
      'LOT-PM-01',
      'LOT-MM-01',
    ]);

    const apercuSuivant = await service.previsualiserImportProduits(
      'produits-suivants.xlsx',
      Buffer.from('second fichier'),
    );
    expect(
      apercuSuivant.produits.map(({ numero_serie }) => numero_serie),
    ).toEqual(['PM03', 'PM04', 'MM02']);
    expect(apercuSuivant.produits.map(({ numero_lot }) => numero_lot)).toEqual([
      'LOT-PM-02',
      'LOT-PM-02',
      'LOT-MM-02',
    ]);
  });
});

function creerLigne(modele: string): ProduitParseDto {
  return {
    type_foyer: 'Foyer amélioré',
    materiaux_utilises: 'Argile',
    modeles_disponibles: modele,
    masse_foyer: '8 kg',
    dimensions_principales: '30 x 40 cm',
    performance_bois_de_feu: '32 %',
    performance_charbon_de_bois: '34 %',
    durabilite: '3 ans',
    capacite_de_production_par_atelier: '20 par mois',
    capacite_totale_de_production: '200 par an',
    capacite_de_stockage: '500 unités',
    conformite: 'conforme',
    numero_serie: '',
    modele,
    categorie: 'Foyer amélioré',
    combustible: 'Bois',
    numero_ligne: 1,
  };
}
