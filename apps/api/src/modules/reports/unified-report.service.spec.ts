jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { ForbiddenException } from '@nestjs/common';
import { UnifiedReportService } from './unified-report.service';
import { TypeRapport } from './dto/unified-report-filter.dto';
import {
  StatutValidationMenage,
  TypeOperationMenage,
} from '../beneficiaires/entities/beneficiaire.entity';
import { CanalDistribution } from '../distributions/entities/distribution.entity/distribution.entity';
import {
  TypeVente,
  StatutPaiementVente,
} from '../ventes/entities/vente.entity';

function queryBuilder(result: unknown[]) {
  const builder = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(result),
  };
  return builder;
}

describe('UnifiedReportService', () => {
  it('counts a reseller-to-final-customer sale without inventing a registered household', async () => {
    const sales = queryBuilder([
      {
        id: 'sale-1',
        type_vente: TypeVente.VENTE_MENAGE_REVENDEUR,
        montant_total: '125000.00',
        statut_paiement: StatutPaiementVente.PAYE,
        date_vente: new Date('2026-03-10T12:00:00Z'),
        vendeur_agent: { organizationId: 'company-1' },
        menage_id: null,
        menage: null,
        revendeur_cree_id: null,
        produits: [{ quantite: 2 }],
        latitude: -18.9,
        longitude: 47.5,
      },
    ]);
    const service = new UnifiedReportService(
      { createQueryBuilder: jest.fn().mockReturnValue(sales) } as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const rapport = await service.obtenirRapport(
      { type_rapport: TypeRapport.ENTREPRISE },
      {
        organizationId: 'company-1',
        role: { name: 'RESPONSABLE_ENTREPRISE' },
      } as never,
    );

    expect(rapport.kpis).toMatchObject({
      ventes_effectuees: 1,
      chiffre_affaires_encaisse: 125000,
      menages_total_vente: 0,
      menages_statut_vente_validee: 0,
    });
    expect(rapport.linecharts.ventes_par_canal[0]).toMatchObject({
      vente_client_final: 1,
    });
    expect(sales.andWhere).toHaveBeenCalledWith(
      expect.stringContaining('vendeurAgent.organizationId'),
      expect.objectContaining({ entrepriseId: 'company-1' }),
    );
  });

  it('aggregates free and subsidized distributions but only includes subsidized prices in revenue', async () => {
    const projects = queryBuilder([
      {
        id: 'project-1',
        titre: 'Projet Nord',
        date_debut_distribution: new Date('2026-01-01'),
        date_fin_distribution: new Date('2026-12-31'),
        date_creation: new Date('2025-12-01'),
      },
    ]);
    const quotas = queryBuilder([
      {
        projet_id: 'project-1',
        region: 'Analamanga',
        quota_foyers: 10,
      },
    ]);
    const distributions = queryBuilder([
      {
        id: 'distribution-free',
        canal: CanalDistribution.GRATUIT,
        prix: null,
        menage_id: 'household-1',
        menage: {
          type_operation: TypeOperationMenage.DISTRIBUTION,
          statut_validation: StatutValidationMenage.VALIDEE,
          projet_id: 'project-1',
        },
        nom_projet: 'Projet Nord',
        region: 'Analamanga',
        date_distribution: new Date('2026-03-10T12:00:00Z'),
        latitude: -18.9,
        longitude: 47.5,
      },
      {
        id: 'distribution-subsidized',
        canal: CanalDistribution.SUBVENTIONNE,
        prix: 3000,
        menage_id: 'household-2',
        menage: {
          type_operation: TypeOperationMenage.DISTRIBUTION,
          statut_validation: StatutValidationMenage.NON_VALIDEE,
          projet_id: 'project-1',
        },
        nom_projet: 'Projet Nord',
        region: 'Analamanga',
        date_distribution: new Date('2026-03-11T12:00:00Z'),
        latitude: -18.8,
        longitude: 47.4,
      },
    ]);
    const sav = jest
      .fn()
      .mockResolvedValue([{ retours: '2', rebuts: '1', incidents: '3' }]);
    const service = new UnifiedReportService(
      {} as never,
      {
        createQueryBuilder: jest.fn().mockReturnValue(distributions),
        manager: { query: sav },
      } as never,
      { createQueryBuilder: jest.fn().mockReturnValue(quotas) } as never,
      { createQueryBuilder: jest.fn().mockReturnValue(projects) } as never,
    );

    const rapport = await service.obtenirRapport(
      { type_rapport: TypeRapport.MINISTERE },
      { organizationId: 'ministry-1', role: { name: 'MINISTERE' } } as never,
    );

    expect(rapport.kpis).toMatchObject({
      distributions_effectuees: 2,
      recettes_declarees_subventionnees: 3000,
      menages_total_distribution: 2,
      menages_statut_distribution_validee: 1,
      ecart_distribution_quota: 8,
      sav_retours: 2,
      sav_rebuts: 1,
      sav_incidents: 3,
    });
    // Retours, rebuts et incidents limités aux foyers des projets du ministère.
    expect(sav).toHaveBeenCalledWith(
      expect.stringContaining("s.categorie_suivi = 'incident'"),
      expect.arrayContaining([['project-1'], ['Projet Nord']]),
    );
    expect(rapport.linecharts.rythme_distributions).toEqual([
      { date: '2026-03', distributions_effectuees: 2 },
    ]);
    expect(rapport.regions).toEqual([
      expect.objectContaining({
        region: 'Analamanga',
        distributions_effectuees: 2,
        quota_foyers: 10,
      }),
    ]);
  });

  it('prevents an enterprise manager from switching to the ministry view', async () => {
    const service = new UnifiedReportService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(
      service.obtenirRapport({ type_rapport: TypeRapport.MINISTERE }, {
        organizationId: 'company-1',
        role: { name: 'RESPONSABLE_ENTREPRISE' },
      } as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('exports the active report data as CSV and XLSX', async () => {
    const service = new UnifiedReportService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const rapport = {
      type_rapport: TypeRapport.ENTREPRISE,
      filtres: { type_rapport: TypeRapport.ENTREPRISE },
      kpis: { ventes_effectuees: 3 },
      linecharts: {
        ventes_par_canal: [{ date: '2026-03', vente_revendeur: 3 }],
      },
      regions: [{ region: 'Analamanga', ventes_effectuees: 3 }],
      cartographie: { operations: [], menages_valides: [], revendeurs: [] },
    };

    const csv = await service.exporter(rapport, 'csv');
    const excel = await service.exporter(rapport, 'xlsx');

    expect(csv.contentType).toContain('text/csv');
    expect(csv.buffer.toString('utf8')).toContain('ventes_effectuees');
    expect(csv.buffer.toString('utf8')).toContain('vente_revendeur');
    expect(excel.contentType).toContain('spreadsheetml');
    expect(excel.buffer.byteLength).toBeGreaterThan(0);
  });
});
