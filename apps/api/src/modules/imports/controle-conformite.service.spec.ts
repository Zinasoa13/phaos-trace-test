import { StatutConformite } from '../products/entities/produit.entity';
import { ControleConformiteService } from './controle-conformite.service';
import { ProduitParseDto } from './dto/produit-parse.dto';

describe('ControleConformiteService', () => {
  it('uses the conformity value supplied in the Excel row', () => {
    const service = new ControleConformiteService();
    const conforme = new ProduitParseDto();
    conforme.conformite = 'conforme';
    const nonConforme = new ProduitParseDto();
    nonConforme.conformite = 'non_conforme';

    expect(service.evaluerLigne(conforme)).toMatchObject({
      statut_conformite: StatutConformite.CONFORME,
      score_risque: 0,
      est_conforme: true,
    });
    expect(service.evaluerLigne(nonConforme)).toMatchObject({
      statut_conformite: StatutConformite.NON_CONFORME,
      score_risque: 100,
      est_conforme: false,
    });
  });
});
