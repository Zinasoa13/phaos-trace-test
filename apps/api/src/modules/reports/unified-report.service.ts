import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import * as ExcelJS from 'exceljs';
import {
  Beneficiaire,
  StatutValidationMenage,
  StatutVenteMenage,
  TypeOperationMenage,
} from '../beneficiaires/entities/beneficiaire.entity';
import {
  Distribution,
  CanalDistribution,
} from '../distributions/entities/distribution.entity/distribution.entity';
import { User } from '../identity/users/entities/user.entity';
import { Projet } from '../projets/entities/projet.entity';
import { ProjetRegion } from '../projets/entities/projet-region.entity';
import {
  TypeRapport,
  UnifiedReportFilterDto,
} from './dto/unified-report-filter.dto';
import {
  TypeVente,
  StatutPaiementVente,
  Vente,
} from '../ventes/entities/vente.entity';
import { RoleName } from '../../common/enums';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';

type RapportRole =
  RoleName.SUPERADMIN | RoleName.RESPONSABLE_ENTREPRISE | RoleName.MINISTERE;
type ExportFormat = 'csv' | 'xlsx' | 'pdf';

export interface UnifiedReportData {
  type_rapport: TypeRapport;
  filtres: Omit<UnifiedReportFilterDto, 'entreprise_id'> & {
    entreprise_id?: string;
  };
  kpis: Record<string, number>;
  linecharts: Record<string, Array<Record<string, string | number>>>;
  regions: Array<Record<string, string | number>>;
  cartographie: {
    operations: Array<Record<string, string | number | null>>;
    menages_valides: Array<Record<string, string | number | null>>;
    revendeurs: Array<Record<string, string | number | null>>;
  };
}

// ── Mise en page PDF du rapport (alignée sur l'écran « Rapports & Résultats »)
const MARGE_PDF = 40;

const COULEURS_PDF = {
  orange: '#EA580C',
  orangeGraphe: '#F26A10',
  bleu: '#1272C8',
  vert: '#16A34A',
  encre: '#0F172A',
  texte: '#64748B',
  bordure: '#E2E8F0',
  fondDoux: '#F1F5F9',
};

const LABELS_KPI_PDF: Record<string, string> = {
  region: 'Région',
  ventes_effectuees: 'Ventes effectuées',
  chiffre_affaires_encaisse: 'Chiffre d’affaires encaissé',
  menages_total_vente: 'Ménages (vente)',
  menages_statut_vente_validee: 'Ménages avec vente validée',
  revendeurs_enregistres: 'Revendeurs enregistrés',
  sav_retours: 'Retours SAV',
  sav_rebuts: 'Rebuts SAV',
  sav_incidents: 'Incidents signalés',
  distributions_effectuees: 'Distributions effectuées',
  recettes_declarees_subventionnees: 'Recettes déclarées (subventionné)',
  menages_total_distribution: 'Ménages (distribution)',
  menages_statut_distribution_validee: 'Ménages avec distribution validée',
  ecart_distribution_quota: 'Écart au quota projet',
  taux_atteinte_quota: 'Taux d’atteinte du quota (%)',
  quota_foyers: 'Quota de foyers',
};

interface ConfigPdf {
  titre: string;
  kpis: string[];
  kpiValide: string;
  courbe: string;
  series: Array<{ cle: string; libelle: string; couleur: string }>;
  barre: { cle: string; libelle: string };
  colonnes: string[];
  methode: string;
}

const CONFIG_PDF: Record<TypeRapport, ConfigPdf> = {
  [TypeRapport.ENTREPRISE]: {
    titre: 'Rapport des ventes et résultats — Entreprise',
    kpis: [
      'ventes_effectuees',
      'distributions_effectuees',
      'chiffre_affaires_encaisse',
      'recettes_declarees_subventionnees',
      'menages_statut_vente_validee',
      'menages_total_vente',
      'revendeurs_enregistres',
      'sav_retours',
      'sav_rebuts',
    ],
    kpiValide: 'menages_statut_vente_validee',
    courbe: 'ventes_par_canal',
    series: [
      {
        cle: 'vente_menage_agent',
        libelle: 'Vente finale (agent)',
        couleur: COULEURS_PDF.orangeGraphe,
      },
      {
        cle: 'vente_revendeur',
        libelle: 'Vente à revendeur',
        couleur: COULEURS_PDF.bleu,
      },
      {
        cle: 'vente_client_final',
        libelle: 'Vente finale par revendeur',
        couleur: COULEURS_PDF.vert,
      },
    ],
    barre: { cle: 'ventes_effectuees', libelle: 'Ventes effectuées' },
    colonnes: ['ventes_effectuees', 'menages_statut_vente_validee'],
    methode:
      'une vente est comptée à son enregistrement terrain (vente finale par agent, vente à revendeur, vente finale par revendeur). Le chiffre d’affaires ne retient que les ventes au statut de paiement « payé ». Un ménage est compté « validé » uniquement après validation de sa vente. Les retours et rebuts SAV portent sur la période et le périmètre filtrés. Aucun impact environnemental n’est déduit automatiquement des ventes.',
  },
  [TypeRapport.MINISTERE]: {
    titre: 'Rapport consolidé des distributions — Ministère',
    kpis: [
      'distributions_effectuees',
      'quota_foyers',
      'taux_atteinte_quota',
      'menages_statut_distribution_validee',
      'menages_total_distribution',
      'ecart_distribution_quota',
      'recettes_declarees_subventionnees',
      'sav_retours',
      'sav_rebuts',
      'sav_incidents',
    ],
    kpiValide: 'menages_statut_distribution_validee',
    courbe: 'progression_quota',
    series: [
      {
        cle: 'distributions_cumulees',
        libelle: 'Distributions cumulées',
        couleur: COULEURS_PDF.orangeGraphe,
      },
      {
        cle: 'cible_quota',
        libelle: 'Trajectoire cible du quota',
        couleur: COULEURS_PDF.bleu,
      },
    ],
    barre: {
      cle: 'distributions_effectuees',
      libelle: 'Distributions effectuées',
    },
    colonnes: [
      'quota_foyers',
      'distributions_effectuees',
      'ecart_distribution_quota',
    ],
    methode:
      'les distributions gratuites et subventionnées sont comptées à leur enregistrement terrain et rapportées au quota de foyers des projets du périmètre. Un ménage est compté « validé » uniquement après validation de sa distribution. Les recettes déclarées ne concernent que le canal subventionné. Les retours, rebuts et incidents signalés (suivi d’usage des ménages) portent sur les foyers distribués dans les projets du périmètre, sur la période filtrée et la région de distribution du foyer. Aucun impact environnemental n’est déduit automatiquement des distributions.',
  },
};

const MOIS_COURTS_PDF = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

/** Nombre au format français, espaces compatibles avec les polices PDF standard. */
function nombrePdf(valeur: number): string {
  return (Number.isFinite(valeur) ? valeur : 0)
    .toLocaleString('fr-FR')
    .replace(/[\u202f\u00a0]/g, ' ');
}

function valeurKpiPdf(cle: string, valeur: number): string {
  if (
    cle === 'chiffre_affaires_encaisse' ||
    cle === 'recettes_declarees_subventionnees'
  ) {
    return `${nombrePdf(valeur)} Ar`;
  }
  if (cle === 'taux_atteinte_quota') return `${nombrePdf(valeur)} %`;
  return nombrePdf(valeur);
}

function datePdf(valeur: string): string {
  const [annee, mois, jour] = valeur.slice(0, 10).split('-');
  return annee && mois && jour ? `${jour}/${mois}/${annee}` : valeur;
}

function periodePdf(debut?: string, fin?: string): string {
  if (debut && fin) return `${datePdf(debut)} – ${datePdf(fin)}`;
  if (debut) return `depuis le ${datePdf(debut)}`;
  if (fin) return `jusqu’au ${datePdf(fin)}`;
  return 'toute la période';
}

function periodePointPdf(date: string): string {
  const mois = /^(\d{4})-(\d{2})$/.exec(date);
  if (mois)
    return `${MOIS_COURTS_PDF[Number(mois[2]) - 1] ?? mois[2]} ${mois[1].slice(2)}`;
  const jour = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return jour ? `${jour[3]}/${jour[2]}` : date;
}

/** Pas de graduation « rond » (1, 2, 5 × 10^n) pour environ 4 intervalles. */
function pasGraduation(maximum: number): number {
  const brut = maximum / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const normalise = brut / puissance;
  const facteur =
    normalise <= 1 ? 1 : normalise <= 2 ? 2 : normalise <= 5 ? 5 : 10;
  return Math.max(1, facteur * puissance);
}

@Injectable()
export class UnifiedReportService {
  constructor(
    @InjectRepository(Vente)
    private readonly venteRepository: Repository<Vente>,
    @InjectRepository(Distribution)
    private readonly distributionRepository: Repository<Distribution>,
    @InjectRepository(ProjetRegion)
    private readonly projetRegionRepository: Repository<ProjetRegion>,
    @InjectRepository(Projet)
    private readonly projetRepository: Repository<Projet>,
  ) {}

  async obtenirRapport(
    filtres: UnifiedReportFilterDto,
    utilisateur: User,
  ): Promise<UnifiedReportData> {
    if (
      filtres.date_debut &&
      filtres.date_fin &&
      new Date(filtres.date_debut).getTime() >
        new Date(filtres.date_fin).getTime()
    ) {
      throw new BadRequestException(
        'date_debut doit être antérieure ou égale à date_fin.',
      );
    }
    const role = this.normaliserRole(utilisateur);
    this.verifierVueAutorisee(filtres.type_rapport, role);

    const organizationId = utilisateur.organizationId;
    if (role !== RoleName.SUPERADMIN && !organizationId) {
      throw new ForbiddenException(
        'Aucune organisation n’est rattachée à ce compte.',
      );
    }

    if (
      filtres.entreprise_id &&
      role !== RoleName.SUPERADMIN &&
      filtres.entreprise_id !== organizationId
    ) {
      throw new ForbiddenException(
        'Vous ne pouvez consulter que les données de votre organisation.',
      );
    }

    if (filtres.type_rapport === TypeRapport.ENTREPRISE) {
      if (filtres.ministere_id) {
        throw new BadRequestException(
          'Le filtre ministere_id est réservé à la vue MINISTERE.',
        );
      }
      const entrepriseId =
        role === RoleName.SUPERADMIN ? filtres.entreprise_id : organizationId;
      return this.rapportEntreprise(filtres, entrepriseId);
    }

    if (filtres.entreprise_id) {
      throw new BadRequestException(
        'Le filtre entreprise_id est réservé à la vue ENTREPRISE.',
      );
    }
    if (filtres.ministere_id && role !== RoleName.SUPERADMIN) {
      throw new ForbiddenException(
        'Le filtre par ministère est réservé au superadmin.',
      );
    }
    return this.rapportMinistere(
      filtres,
      role === RoleName.SUPERADMIN ? undefined : organizationId,
      role,
    );
  }

  async exporter(
    rapport: UnifiedReportData,
    format: ExportFormat,
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    if (format === 'csv') {
      const lignes = this.lignesExport(rapport);
      const csv = lignes
        .map((ligne) =>
          ligne.map((cellule) => this.csvCellule(cellule)).join(';'),
        )
        .join('\r\n');
      return {
        buffer: Buffer.from(`\uFEFF${csv}`, 'utf8'),
        contentType: 'text/csv; charset=utf-8',
        filename: `rapport-${rapport.type_rapport.toLowerCase()}.csv`,
      };
    }

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const kpis = workbook.addWorksheet('Indicateurs');
      kpis.addRows(
        this.lignesExport(rapport).slice(
          0,
          Object.keys(rapport.kpis).length + 1,
        ),
      );
      const series = workbook.addWorksheet('Séries');
      series.addRow(['Graphique', 'Période', 'Indicateur', 'Valeur']);
      for (const [graphique, points] of Object.entries(rapport.linecharts)) {
        for (const point of points) {
          for (const [indicateur, valeur] of Object.entries(point)) {
            if (indicateur !== 'date') {
              series.addRow([graphique, point.date, indicateur, valeur]);
            }
          }
        }
      }
      const regions = workbook.addWorksheet('Régions');
      const regionRows = rapport.regions;
      regions.addRow(
        regionRows.length ? Object.keys(regionRows[0]) : ['Région'],
      );
      for (const region of regionRows) regions.addRow(Object.values(region));
      const output = await workbook.xlsx.writeBuffer();
      return {
        buffer: Buffer.from(output),
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `rapport-${rapport.type_rapport.toLowerCase()}.xlsx`,
      };
    }

    const pdf = await this.genererPdf(rapport);
    return {
      buffer: pdf,
      contentType: 'application/pdf',
      filename: `rapport-${rapport.type_rapport.toLowerCase()}.pdf`,
    };
  }

  /**
   * Montant d'une vente : le total enregistré, ou à défaut calculé
   * automatiquement (prix unitaire × quantité, puis somme des lignes produit).
   */
  private montantVente(vente: Vente, quantiteTotale: number): number {
    const total = Number(vente.montant_total) || 0;
    if (total > 0) return total;
    const prixVente = Number(vente.prix_unitaire) || 0;
    if (prixVente > 0) return prixVente * Math.max(quantiteTotale, 1);
    return (vente.produits ?? []).reduce(
      (somme, ligne) =>
        somme + (Number(ligne.prix_unitaire) || 0) * (Number(ligne.quantite) || 1),
      0,
    );
  }

  private async rapportEntreprise(
    filtres: UnifiedReportFilterDto,
    entrepriseId?: string,
  ): Promise<UnifiedReportData> {
    const qb = this.venteRepository
      .createQueryBuilder('vente')
      .leftJoinAndSelect('vente.vendeurAgent', 'vendeurAgent')
      .leftJoinAndSelect('vente.revendeurCree', 'revendeurCree')
      .leftJoinAndSelect('vente.menage', 'menage')
      .leftJoinAndSelect('vente.produits', 'venteProduit');

    this.appliquerDates(qb, 'vente.date_vente', filtres);
    if (filtres.region?.trim()) {
      if (this.normaliser(filtres.region) === 'non renseignée') {
        qb.andWhere(
          "NULLIF(TRIM(COALESCE(vente.region, menage.faritra, menage.region)), '') IS NULL",
        );
      } else {
        qb.andWhere(
          "COALESCE(NULLIF(TRIM(vente.region), ''), NULLIF(TRIM(menage.faritra), ''), NULLIF(TRIM(menage.region), '')) ILIKE :region",
          { region: `%${filtres.region.trim()}%` },
        );
      }
    }
    if (filtres.projet_id) {
      qb.andWhere('menage.projet_id = :projetId', {
        projetId: filtres.projet_id,
      });
    }
    if (entrepriseId) {
      qb.andWhere(
        '(vendeurAgent.organizationId = :entrepriseId OR EXISTS (SELECT 1 FROM vente_produits vp_ent INNER JOIN produits p_ent ON p_ent.id = vp_ent.produit_id INNER JOIN lots_produit lp_ent ON lp_ent.id = p_ent.lot_produit_id WHERE vp_ent.vente_id = vente.id AND lp_ent.id_entreprise_ref = :entrepriseId) OR (vente.type_vente = :venteRevendeurClient AND EXISTS (SELECT 1 FROM ventes vente_initiale JOIN users agent_initial ON agent_initial.id = vente_initiale.vendeur_agent_id WHERE vente_initiale.revendeur_cree_id = vente.vendeur_agent_id AND vente_initiale.type_vente = :venteRevendeur AND (agent_initial."organizationId" = :entrepriseId OR EXISTS (SELECT 1 FROM vente_produits vp_init INNER JOIN produits p_init ON p_init.id = vp_init.produit_id INNER JOIN lots_produit lp_init ON lp_init.id = p_init.lot_produit_id WHERE vp_init.vente_id = vente_initiale.id AND lp_init.id_entreprise_ref = :entrepriseId)))))',
        {
          entrepriseId,
          venteRevendeurClient: TypeVente.VENTE_MENAGE_REVENDEUR,
          venteRevendeur: TypeVente.VENTE_REVENDEUR,
        },
      );
    }

    const ventes = await qb.getMany();
    const distributionsQb = this.distributionRepository
      .createQueryBuilder('distribution')
      .leftJoin('distribution.produit', 'distributionProduit')
      .leftJoin('distributionProduit.lotProduit', 'distributionLot')
      .leftJoin('distribution.menage', 'distributionMenage');
    this.appliquerDates(
      distributionsQb,
      'distribution.date_distribution',
      filtres,
    );
    if (entrepriseId) {
      distributionsQb.andWhere(
        'distributionLot.id_entreprise_ref = :entrepriseId',
        { entrepriseId },
      );
    }
    if (filtres.region?.trim()) {
      distributionsQb.andWhere('distribution.region ILIKE :region', {
        region: `%${filtres.region.trim()}%`,
      });
    }
    if (filtres.projet_id) {
      distributionsQb.andWhere('distributionMenage.projet_id = :projetId', {
        projetId: filtres.projet_id,
      });
    }
    const distributions = await distributionsQb.getMany();
    const [savRetours, savRebuts] = await Promise.all([
      this.compterMouvementsSav(Retour, 'date_retour', filtres, entrepriseId),
      this.compterMouvementsSav(Rebut, 'date_rebut', filtres, entrepriseId),
    ]);
    const menagesVente = new Map<string, Beneficiaire>();
    const revendeurs = new Set<string>();
    const parRegion = new Map<
      string,
      { ventes: number; menages: Set<string> }
    >();
    const ventesParCanal = new Map<string, Record<string, string | number>>();
    const ecoulement = new Map<string, Record<string, string | number>>();
    let chiffreAffaires = 0;

    for (const vente of ventes) {
      const region = this.regionVente(vente);
      const periode = this.periode(vente.date_vente, filtres);
      const quantite = (vente.produits ?? []).reduce(
        (total, produit) => total + (Number(produit.quantite) || 0),
        0,
      );
      if (vente.statut_paiement === StatutPaiementVente.PAYE) {
        chiffreAffaires += this.montantVente(vente, quantite);
      }
      if (vente.menage_id && vente.menage) {
        menagesVente.set(vente.menage_id, vente.menage);
      }
      if (
        vente.type_vente === TypeVente.VENTE_REVENDEUR &&
        vente.revendeur_cree_id
      ) {
        revendeurs.add(vente.revendeur_cree_id);
      }

      const regionStats = parRegion.get(region) ?? {
        ventes: 0,
        menages: new Set<string>(),
      };
      regionStats.ventes += 1;
      if (
        vente.menage_id &&
        vente.menage?.statut_vente === StatutVenteMenage.VALIDEE
      ) {
        regionStats.menages.add(vente.menage_id);
      }
      parRegion.set(region, regionStats);

      const canalPoint = ventesParCanal.get(periode) ?? {
        date: periode,
        vente_revendeur: 0,
        vente_menage_agent: 0,
        vente_client_final: 0,
      };
      if (vente.type_vente === TypeVente.VENTE_REVENDEUR) {
        canalPoint.vente_revendeur = Number(canalPoint.vente_revendeur) + 1;
      } else if (vente.type_vente === TypeVente.VENTE_MENAGE_AGENT) {
        canalPoint.vente_menage_agent =
          Number(canalPoint.vente_menage_agent) + 1;
      } else {
        canalPoint.vente_client_final =
          Number(canalPoint.vente_client_final) + 1;
      }
      ventesParCanal.set(periode, canalPoint);

      const sellThroughPoint = ecoulement.get(periode) ?? {
        date: periode,
        unites_cedees_revendeurs: 0,
        unites_vendues_clients: 0,
      };
      if (vente.type_vente === TypeVente.VENTE_REVENDEUR) {
        sellThroughPoint.unites_cedees_revendeurs =
          Number(sellThroughPoint.unites_cedees_revendeurs) + quantite;
      } else {
        sellThroughPoint.unites_vendues_clients =
          Number(sellThroughPoint.unites_vendues_clients) + quantite;
      }
      ecoulement.set(periode, sellThroughPoint);
    }

    const pointsVentes = Array.from(ventesParCanal.values()).sort(
      this.trierParDate,
    );
    const distributionsParDate = new Map<
      string,
      { total: number; gratuit: number; subventionne: number }
    >();
    let recettesSubventionnees = 0;
    for (const distribution of distributions) {
      const periode = this.periode(distribution.date_distribution, filtres);
      const point = distributionsParDate.get(periode) ?? {
        total: 0,
        gratuit: 0,
        subventionne: 0,
      };
      point.total += 1;
      if (distribution.canal === CanalDistribution.SUBVENTIONNE) {
        point.subventionne += 1;
        if (distribution.prix !== null) {
          recettesSubventionnees += Number(distribution.prix) || 0;
        }
      } else {
        point.gratuit += 1;
      }
      distributionsParDate.set(periode, point);
    }
    const pointsDistributions = Array.from(distributionsParDate.entries())
      .map(([date, c]) => ({
        date,
        distributions_effectuees: c.total,
        distributions_gratuites: c.gratuit,
        distributions_subventionnees: c.subventionne,
      }))
      .sort(this.trierParDate);
    const pointsEcoulement = Array.from(ecoulement.values()).sort(
      this.trierParDate,
    );
    const menagesValidesCarte = new Map<
      string,
      Record<string, string | number | null>
    >();
    const revendeursCarte = new Map<
      string,
      Record<string, string | number | null>
    >();
    for (const vente of ventes) {
      if (
        vente.menage_id &&
        vente.menage?.statut_vente === StatutVenteMenage.VALIDEE &&
        this.aCoordonnees(vente.latitude, vente.longitude)
      ) {
        menagesValidesCarte.set(vente.menage_id, {
          id: vente.menage_id,
          nom: vente.menage.nom_chef_menage ?? vente.nom_acheteur,
          latitude: vente.latitude,
          longitude: vente.longitude,
          region: this.regionVente(vente),
        });
      }
      if (
        vente.type_vente === TypeVente.VENTE_REVENDEUR &&
        vente.revendeur_cree_id &&
        this.aCoordonnees(vente.latitude, vente.longitude)
      ) {
        revendeursCarte.set(vente.revendeur_cree_id, {
          id: vente.revendeur_cree_id,
          nom: vente.revendeurCree
            ? `${vente.revendeurCree.firstName} ${vente.revendeurCree.lastName}`.trim()
            : vente.nom_acheteur,
          latitude: vente.latitude,
          longitude: vente.longitude,
          region: this.regionVente(vente),
        });
      }
    }
    return {
      type_rapport: TypeRapport.ENTREPRISE,
      filtres: { ...filtres, entreprise_id: entrepriseId },
      kpis: {
        ventes_effectuees: ventes.length,
        distributions_effectuees: distributions.length,
        chiffre_affaires_encaisse: Number(chiffreAffaires.toFixed(2)),
        recettes_declarees_subventionnees: Number(
          recettesSubventionnees.toFixed(2),
        ),
        menages_total_vente: menagesVente.size,
        menages_statut_vente_validee: Array.from(menagesVente.values()).filter(
          (menage) => menage.statut_vente === StatutVenteMenage.VALIDEE,
        ).length,
        revendeurs_enregistres: revendeurs.size,
        sav_retours: savRetours,
        sav_rebuts: savRebuts,
      },
      linecharts: {
        ventes_par_canal: pointsVentes,
        ecoulement_revendeurs: pointsEcoulement,
        distributions_effectuees: pointsDistributions,
      },
      regions: Array.from(parRegion.entries())
        .map(([region, stats]) => ({
          region,
          ventes_effectuees: stats.ventes,
          menages_statut_vente_validee: stats.menages.size,
        }))
        .sort(
          (a, b) => Number(b.ventes_effectuees) - Number(a.ventes_effectuees),
        ),
      cartographie: {
        operations: ventes
          .filter((vente) => this.aCoordonnees(vente.latitude, vente.longitude))
          .map((vente) => ({
            id: vente.id,
            latitude: vente.latitude,
            longitude: vente.longitude,
            region: this.regionVente(vente),
            type: vente.type_vente,
          })),
        menages_valides: Array.from(menagesValidesCarte.values()),
        revendeurs: Array.from(revendeursCarte.values()),
      },
    };
  }

  private async rapportMinistere(
    filtres: UnifiedReportFilterDto,
    organizationId: string | undefined,
    role: RapportRole,
  ): Promise<UnifiedReportData> {
    const projetsQb = this.projetRepository.createQueryBuilder('projet');
    if (filtres.projet_id) {
      projetsQb.andWhere('projet.id = :projetId', {
        projetId: filtres.projet_id,
      });
    }
    if (role === RoleName.SUPERADMIN && filtres.ministere_id) {
      projetsQb.andWhere('projet.ministere_id = :ministereId', {
        ministereId: filtres.ministere_id,
      });
    }
    if (organizationId && role !== RoleName.SUPERADMIN) {
      const champOrganisation =
        role === RoleName.MINISTERE
          ? 'projet.ministere_id'
          : 'projet.bailleur_id';
      projetsQb.andWhere(`${champOrganisation} = :organizationId`, {
        organizationId,
      });
    }
    const projets = await projetsQb.getMany();
    const projetIds = projets.map((projet) => projet.id);
    const titresProjet = projets.map((projet) => projet.titre);
    const quotasQb = this.projetRegionRepository
      .createQueryBuilder('pr')
      .leftJoinAndSelect('pr.projet', 'projet');
    if (projetIds.length) {
      quotasQb.andWhere('pr.projet_id IN (:...projetIds)', { projetIds });
    } else if (
      (organizationId && role !== RoleName.SUPERADMIN) ||
      filtres.projet_id ||
      filtres.ministere_id
    ) {
      quotasQb.andWhere('1 = 0');
    }
    if (filtres.region?.trim()) {
      if (this.normaliser(filtres.region) === 'non renseignée') {
        quotasQb.andWhere("NULLIF(TRIM(pr.region), '') IS NULL");
      } else {
        quotasQb.andWhere('pr.region ILIKE :region', {
          region: `%${filtres.region.trim()}%`,
        });
      }
    }
    const quotas = await quotasQb.getMany();

    const qb = this.distributionRepository
      .createQueryBuilder('distribution')
      .leftJoinAndSelect('distribution.menage', 'menage');
    this.appliquerDates(qb, 'distribution.date_distribution', filtres);
    if (filtres.region?.trim()) {
      if (this.normaliser(filtres.region) === 'non renseignée') {
        qb.andWhere("NULLIF(TRIM(distribution.region), '') IS NULL");
      } else {
        qb.andWhere('distribution.region ILIKE :region', {
          region: `%${filtres.region.trim()}%`,
        });
      }
    }
    if (projetIds.length) {
      qb.andWhere(
        '(menage.projet_id IN (:...projetIds) OR distribution.nom_projet IN (:...titresProjet))',
        { projetIds, titresProjet },
      );
    } else if (
      (organizationId && role !== RoleName.SUPERADMIN) ||
      filtres.projet_id ||
      filtres.ministere_id
    ) {
      qb.andWhere('1 = 0');
    }
    const distributions = await qb.getMany();
    const perimetreRestreint = Boolean(
      (organizationId && role !== RoleName.SUPERADMIN) ||
        filtres.projet_id ||
        filtres.ministere_id,
    );
    const sav = await this.compterSavMinistere(
      filtres,
      projetIds,
      titresProjet,
      perimetreRestreint,
    );

    const countByRegion = new Map<string, number>();
    const uniqueMenages = new Set<string>();
    const menagesValides = new Set<string>();
    const distributionsByDate = new Map<string, number>();
    let recettes = 0;

    for (const distribution of distributions) {
      const region = distribution.region?.trim() || 'Non renseignée';
      if (distribution.menage_id) {
        uniqueMenages.add(distribution.menage_id);
        // The current model stores distribution validation on statut_validation
        // and distinguishes it from sales with type_operation.
        if (
          distribution.menage?.type_operation ===
            TypeOperationMenage.DISTRIBUTION &&
          distribution.menage.statut_validation ===
            StatutValidationMenage.VALIDEE
        ) {
          menagesValides.add(distribution.menage_id);
        }
      }
      if (
        distribution.canal === CanalDistribution.SUBVENTIONNE &&
        distribution.prix !== null
      ) {
        recettes += Number(distribution.prix) || 0;
      }
      countByRegion.set(region, (countByRegion.get(region) ?? 0) + 1);
      const date = this.periode(distribution.date_distribution, filtres);
      distributionsByDate.set(date, (distributionsByDate.get(date) ?? 0) + 1);
    }

    const quotaByRegion = new Map<string, number>();
    for (const quota of quotas) {
      const region = quota.region?.trim() || 'Non renseignée';
      quotaByRegion.set(
        region,
        (quotaByRegion.get(region) ?? 0) + quota.quota_foyers,
      );
    }
    const regions = new Set([...quotaByRegion.keys(), ...countByRegion.keys()]);
    const regionsData = Array.from(regions)
      .map((region) => {
        const quota = quotaByRegion.get(region) ?? 0;
        const distributed = countByRegion.get(region) ?? 0;
        return {
          region,
          quota_foyers: quota,
          distributions_effectuees: distributed,
          ecart_distribution_quota: quota - distributed,
        };
      })
      .sort(
        (a, b) =>
          Number(b.distributions_effectuees) -
          Number(a.distributions_effectuees),
      );

    const totalQuota = quotas.reduce(
      (total, quota) => total + quota.quota_foyers,
      0,
    );
    const seriesByDate = Array.from(distributionsByDate.entries())
      .map(([date, count]) => ({ date, count }))
      .sort(this.trierParDate);
    let cumul = 0;
    const progression = seriesByDate.map(({ date, count }) => {
      cumul += count;
      return {
        date,
        distributions_cumulees: cumul,
        cible_quota: this.cibleCumulative(date, totalQuota, projets),
      };
    });

    const cartographieOperations = distributions
      .filter((distribution) =>
        this.aCoordonnees(distribution.latitude, distribution.longitude),
      )
      .map((distribution) => ({
        id: distribution.id,
        latitude: distribution.latitude,
        longitude: distribution.longitude,
        region: distribution.region,
        canal: distribution.canal,
      }));
    const cartographieMenagesParId = new Map<
      string,
      Record<string, string | number | null>
    >();
    for (const distribution of distributions) {
      if (
        distribution.menage_id &&
        distribution.menage?.type_operation ===
          TypeOperationMenage.DISTRIBUTION &&
        distribution.menage.statut_validation ===
          StatutValidationMenage.VALIDEE &&
        this.aCoordonnees(distribution.latitude, distribution.longitude)
      ) {
        cartographieMenagesParId.set(distribution.menage_id, {
          id: distribution.menage_id,
          nom: distribution.menage.nom_chef_menage ?? distribution.beneficiaire,
          latitude: distribution.latitude,
          longitude: distribution.longitude,
          region: distribution.region,
        });
      }
    }
    const cartographieMenages = Array.from(cartographieMenagesParId.values());

    return {
      type_rapport: TypeRapport.MINISTERE,
      filtres: { ...filtres },
      kpis: {
        distributions_effectuees: distributions.length,
        recettes_declarees_subventionnees: Number(recettes.toFixed(2)),
        menages_total_distribution: uniqueMenages.size,
        menages_statut_distribution_validee: menagesValides.size,
        ecart_distribution_quota: totalQuota - distributions.length,
        quota_foyers: totalQuota,
        taux_atteinte_quota:
          totalQuota > 0
            ? Number(((distributions.length / totalQuota) * 100).toFixed(2))
            : 0,
        sav_retours: sav.retours,
        sav_rebuts: sav.rebuts,
        sav_incidents: sav.incidents,
      },
      linecharts: {
        progression_quota: progression,
        rythme_distributions: seriesByDate.map(({ date, count }) => ({
          date,
          distributions_effectuees: count,
        })),
      },
      regions: regionsData,
      cartographie: {
        operations: cartographieOperations,
        menages_valides: cartographieMenages,
        revendeurs: [],
      },
    };
  }

  /**
   * Retours, rebuts et incidents (suivi d'usage des ménages) des foyers
   * distribués dans les projets du périmètre du rapport ministère.
   * Période : date du mouvement / du suivi. Région : région où le foyer a été
   * distribué (et non celle de l'entrepôt qui a traité le retour ou le rebut).
   */
  private async compterSavMinistere(
    filtres: UnifiedReportFilterDto,
    projetIds: string[],
    titresProjet: string[],
    perimetreRestreint: boolean,
  ): Promise<{ retours: number; rebuts: number; incidents: number }> {
    if (!projetIds.length && perimetreRestreint) {
      return { retours: 0, rebuts: 0, incidents: 0 };
    }
    const params: unknown[] = [];
    const param = (valeur: unknown) => {
      params.push(valeur);
      return `$${params.length}`;
    };
    const perimetre = projetIds.length
      ? `(b.projet_id = ANY(${param(projetIds)}::uuid[]) OR d.nom_projet = ANY(${param(titresProjet)}::text[]))`
      : 'TRUE';
    const dateDebut = filtres.date_debut
      ? param(new Date(filtres.date_debut))
      : null;
    let dateFin: string | null = null;
    if (filtres.date_fin) {
      const fin = new Date(filtres.date_fin);
      if (/^\d{4}-\d{2}-\d{2}$/.test(filtres.date_fin)) {
        fin.setDate(fin.getDate() + 1);
      }
      dateFin = param(fin);
    }
    const regionBrute = filtres.region?.trim();
    const sansRegion =
      !!regionBrute && this.normaliser(regionBrute) === 'non renseignée';
    const region =
      regionBrute && !sansRegion ? param(`%${regionBrute}%`) : null;
    const conditions = (colonneDate: string, colonneRegion: string) => {
      const morceaux: string[] = [];
      if (dateDebut) morceaux.push(`${colonneDate} >= ${dateDebut}`);
      if (dateFin) morceaux.push(`${colonneDate} < ${dateFin}`);
      if (sansRegion) {
        morceaux.push(`NULLIF(TRIM(${colonneRegion}), '') IS NULL`);
      } else if (region) {
        morceaux.push(`${colonneRegion} ILIKE ${region}`);
      }
      return morceaux.map((morceau) => ` AND ${morceau}`).join('');
    };

    const lignes: Array<{
      retours: string | number;
      rebuts: string | number;
      incidents: string | number;
    }> = await this.distributionRepository.manager.query(
      `WITH foyers AS (
         SELECT DISTINCT d.produit_id, d.region
           FROM distributions d
           LEFT JOIN beneficiaires b ON b.id = d.menage_id
          WHERE d.produit_id IS NOT NULL AND ${perimetre}
       )
       SELECT
         (SELECT COUNT(*) FROM retours r
           WHERE EXISTS (SELECT 1 FROM foyers f
                          WHERE f.produit_id = r.produit_id${conditions('r.date_retour', 'f.region')})) AS retours,
         (SELECT COUNT(*) FROM rebuts x
           WHERE EXISTS (SELECT 1 FROM foyers f
                          WHERE f.produit_id = x.produit_id${conditions('x.date_rebut', 'f.region')})) AS rebuts,
         (SELECT COUNT(*) FROM suivi_usage_sav s
           WHERE s.categorie_suivi = 'incident'
             AND COALESCE(s.type_beneficiaire, 'MENAGE') = 'MENAGE'
             AND EXISTS (SELECT 1 FROM foyers f
                          WHERE f.produit_id = s.produit_id${conditions('s.date_suivi', 'f.region')})) AS incidents`,
      params,
    );
    const ligne = lignes[0];
    return {
      retours: Number(ligne?.retours ?? 0),
      rebuts: Number(ligne?.rebuts ?? 0),
      incidents: Number(ligne?.incidents ?? 0),
    };
  }

  /**
   * Nombre de retours / rebuts SAV sur la période et la région filtrées.
   * Pour une entreprise : mouvements de ses agents ou portant sur ses produits
   * (lot de l'entreprise ou entrepôt rattaché à l'entreprise).
   */
  private async compterMouvementsSav(
    entite: typeof Retour | typeof Rebut,
    colonneDate: 'date_retour' | 'date_rebut',
    filtres: UnifiedReportFilterDto,
    entrepriseId?: string,
  ): Promise<number> {
    const qb = this.venteRepository.manager
      .getRepository<Retour | Rebut>(entite)
      .createQueryBuilder('mouvement')
      .leftJoin('mouvement.agent', 'agent')
      .leftJoin('mouvement.produit', 'produit')
      .leftJoin('produit.lotProduit', 'lot');
    this.appliquerDates(qb, `mouvement.${colonneDate}`, filtres);
    if (filtres.region?.trim()) {
      if (this.normaliser(filtres.region) === 'non renseignée') {
        qb.andWhere("NULLIF(TRIM(mouvement.region), '') IS NULL");
      } else {
        qb.andWhere('mouvement.region ILIKE :region', {
          region: `%${filtres.region.trim()}%`,
        });
      }
    }
    if (entrepriseId) {
      qb.andWhere(
        '(agent.organizationId = :entrepriseId OR lot.id_entreprise_ref = :entrepriseId OR EXISTS (SELECT 1 FROM entrepots_organizations eo_sav WHERE eo_sav.entrepot_id = produit.entrepot_id AND eo_sav.organization_id = :entrepriseId))',
        { entrepriseId },
      );
    }
    return qb.getCount();
  }

  private appliquerDates<T extends ObjectLiteral>(
    qb: SelectQueryBuilder<T>,
    colonne: string,
    filtres: UnifiedReportFilterDto,
  ): void {
    if (filtres.date_debut) {
      qb.andWhere(`${colonne} >= :dateDebut`, {
        dateDebut: new Date(filtres.date_debut),
      });
    }
    if (filtres.date_fin) {
      const dateFin = new Date(filtres.date_fin);
      if (/^\d{4}-\d{2}-\d{2}$/.test(filtres.date_fin)) {
        dateFin.setDate(dateFin.getDate() + 1);
      }
      qb.andWhere(`${colonne} < :dateFin`, { dateFin });
    }
  }

  private regionVente(vente: Vente): string {
    return (
      vente.region?.trim() ||
      vente.menage?.faritra?.trim() ||
      vente.menage?.region?.trim() ||
      'Non renseignée'
    );
  }

  private aCoordonnees(
    latitude: number | null | undefined,
    longitude: number | null | undefined,
  ): boolean {
    return (
      typeof latitude === 'number' &&
      typeof longitude === 'number' &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude)
    );
  }

  private periode(
    dateValue: Date | string,
    filtres: UnifiedReportFilterDto,
  ): string {
    const date = new Date(dateValue);
    const dateDebut = filtres.date_debut
      ? new Date(filtres.date_debut)
      : undefined;
    const dateFin = filtres.date_fin ? new Date(filtres.date_fin) : undefined;
    const plageEnJours =
      dateDebut && dateFin
        ? (dateFin.getTime() - dateDebut.getTime()) / 86_400_000
        : Number.POSITIVE_INFINITY;
    return plageEnJours > 90
      ? date.toISOString().slice(0, 7)
      : date.toISOString().slice(0, 10);
  }

  private cibleCumulative(
    dateKey: string,
    quota: number,
    projets: Projet[],
  ): number {
    if (!quota) return 0;
    const date = new Date(dateKey);
    const starts = projets.map(
      (projet) => projet.date_debut_distribution ?? projet.date_creation,
    );
    const ends = projets.map(
      (projet) =>
        projet.date_fin_distribution ??
        projet.date_distribution_prevue ??
        projet.date_creation,
    );
    const debut = starts.length
      ? Math.min(...starts.map((value) => new Date(value).getTime()))
      : date.getTime();
    const fin = ends.length
      ? Math.max(...ends.map((value) => new Date(value).getTime()))
      : debut;
    if (fin <= debut) return date.getTime() >= fin ? quota : 0;
    const progression = Math.min(
      1,
      Math.max(0, (date.getTime() - debut) / (fin - debut)),
    );
    return Number((quota * progression).toFixed(2));
  }

  private trierParDate(
    this: void,
    a: { date?: string | number },
    b: { date?: string | number },
  ): number {
    return String(a.date ?? '').localeCompare(String(b.date ?? ''));
  }

  private normaliserRole(utilisateur: User): RapportRole {
    const raw =
      typeof utilisateur.role === 'string'
        ? utilisateur.role
        : utilisateur.role?.name;
    const role = (raw ?? '').toUpperCase();
    if (role === RoleName.SUPERADMIN) return RoleName.SUPERADMIN;
    if (role === RoleName.RESPONSABLE_ENTREPRISE)
      return RoleName.RESPONSABLE_ENTREPRISE;
    if (role === RoleName.MINISTERE) return RoleName.MINISTERE;
    throw new ForbiddenException(
      'Ce rôle ne peut pas consulter le rapport unifié.',
    );
  }

  private verifierVueAutorisee(type: TypeRapport, role: RapportRole): void {
    if (role === RoleName.SUPERADMIN) return;
    if (
      role === RoleName.RESPONSABLE_ENTREPRISE &&
      type !== TypeRapport.ENTREPRISE
    ) {
      throw new ForbiddenException(
        'Le rôle Responsable Entreprise est limité à la vue ENTREPRISE.',
      );
    }
    if (role === RoleName.MINISTERE && type !== TypeRapport.MINISTERE) {
      throw new ForbiddenException(
        'Le rôle Ministère est limité à la vue MINISTERE.',
      );
    }
  }

  private normaliser(value: string | null | undefined): string {
    return (value ?? '').trim().toLocaleLowerCase('fr-FR');
  }

  private lignesExport(
    rapport: UnifiedReportData,
  ): Array<Array<string | number>> {
    const lignes: Array<Array<string | number>> = [
      ['Indicateur', 'Valeur'],
      ...Object.entries(rapport.kpis),
      [],
      ['Graphique', 'Période', 'Indicateur', 'Valeur'],
    ];
    for (const [graphique, points] of Object.entries(rapport.linecharts)) {
      for (const point of points) {
        for (const [indicateur, valeur] of Object.entries(point)) {
          if (indicateur !== 'date') {
            lignes.push([graphique, point.date, indicateur, valeur]);
          }
        }
      }
    }
    lignes.push([], ['Région', ...Object.keys(rapport.regions[0] ?? {})]);
    for (const region of rapport.regions) {
      lignes.push([
        String(region.region),
        ...Object.entries(region)
          .filter(([key]) => key !== 'region')
          .map(([, value]) => value),
      ]);
    }
    return lignes;
  }

  private csvCellule(value: string | number): string {
    const texte = String(value ?? '');
    return /[;"\n\r,]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
  }

  /** Libellé du périmètre (entreprise / projet + région) pour l'en-tête PDF. */
  private async perimetrePdf(rapport: UnifiedReportData): Promise<string> {
    const { filtres } = rapport;
    let portee: string;
    if (rapport.type_rapport === TypeRapport.ENTREPRISE) {
      portee = 'toutes les entreprises';
      if (filtres.entreprise_id) {
        const lignes: Array<{ name: string }> =
          await this.projetRepository.manager.query(
            'SELECT name FROM organizations WHERE id = $1 LIMIT 1',
            [filtres.entreprise_id],
          );
        portee = lignes[0]?.name ?? 'entreprise sélectionnée';
      }
    } else {
      portee = 'projets du périmètre';
      if (filtres.projet_id) {
        const projet = await this.projetRepository.findOne({
          where: { id: filtres.projet_id },
        });
        portee = projet?.titre ?? 'projet sélectionné';
      }
    }
    return `${portee}, ${filtres.region?.trim() || 'toutes les régions'}`;
  }

  private async genererPdf(rapport: UnifiedReportData): Promise<Buffer> {
    const { default: PDFDocument } = await import('pdfkit');
    const perimetre = await this.perimetrePdf(rapport);
    const doc = new PDFDocument({
      size: 'A4',
      margin: MARGE_PDF,
      bufferPages: true,
      info: { Title: 'Rapport PHAOS COOKTRACE', Author: 'Cabinet PHAOS' },
    });
    const morceaux: Buffer[] = [];
    doc.on('data', (morceau: Buffer) => morceaux.push(morceau));
    const termine = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(morceaux)));
      doc.on('error', reject);
    });

    const config = CONFIG_PDF[rapport.type_rapport];
    const largeur = doc.page.width - MARGE_PDF * 2;
    const gauche = MARGE_PDF;
    let y = MARGE_PDF;

    // ── En-tête ────────────────────────────────────────────────────────────
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(COULEURS_PDF.orange)
      .text('PHAOS COOKTRACE', gauche, y);
    y += 12;
    doc
      .font('Helvetica-Bold')
      .fontSize(16)
      .fillColor(COULEURS_PDF.encre)
      .text(config.titre, gauche, y, { width: largeur - 80 });
    y = doc.y + 3;
    const genereLe = new Date().toLocaleDateString('fr-FR');
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(COULEURS_PDF.texte)
      .text(
        `Période : ${periodePdf(rapport.filtres.date_debut, rapport.filtres.date_fin)} · Périmètre : ${perimetre} · Généré le ${genereLe}`,
        gauche,
        y,
        { width: largeur - 80 },
      );
    y = doc.y;
    // Badge « PHAOS »
    const badgeX = gauche + largeur - 58;
    doc
      .roundedRect(badgeX, MARGE_PDF, 58, 22, 4)
      .lineWidth(0.8)
      .strokeColor(COULEURS_PDF.bordure)
      .stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(COULEURS_PDF.encre)
      .text('PHAOS', badgeX, MARGE_PDF + 7, { width: 58, align: 'center' });
    y += 14;

    // ── KPI (grille 4 colonnes) ───────────────────────────────────────────
    const kpis = config.kpis.filter(
      (cle) => typeof rapport.kpis[cle] === 'number',
    );
    const ecartKpi = 10;
    const largeurKpi = (largeur - ecartKpi * 3) / 4;
    const hauteurKpi = 54;
    kpis.forEach((cle, index) => {
      const colonne = index % 4;
      const ligne = Math.floor(index / 4);
      const x = gauche + colonne * (largeurKpi + ecartKpi);
      const yk = y + ligne * (hauteurKpi + ecartKpi);
      doc
        .roundedRect(x, yk, largeurKpi, hauteurKpi, 5)
        .lineWidth(0.8)
        .fillAndStroke('#FFFFFF', COULEURS_PDF.bordure);
      doc
        .rect(x, yk + 1, 3, hauteurKpi - 2)
        .fill(
          cle === config.kpiValide ? COULEURS_PDF.vert : COULEURS_PDF.bordure,
        );
      doc
        .font('Helvetica')
        .fontSize(6.8)
        .fillColor(COULEURS_PDF.texte)
        .text((LABELS_KPI_PDF[cle] ?? cle).toUpperCase(), x + 10, yk + 8, {
          width: largeurKpi - 16,
          height: 18,
          ellipsis: true,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(14)
        .fillColor(COULEURS_PDF.encre)
        .text(valeurKpiPdf(cle, rapport.kpis[cle]), x + 10, yk + 30, {
          width: largeurKpi - 16,
          lineBreak: false,
          ellipsis: true,
        });
    });
    y += Math.ceil(kpis.length / 4) * (hauteurKpi + ecartKpi) + 8;

    // ── Graphiques (2 colonnes) ───────────────────────────────────────────
    const ecartGraphe = 18;
    const largeurGraphe = (largeur - ecartGraphe) / 2;
    const points = rapport.linecharts[config.courbe] ?? [];
    const mensuel =
      points.length > 0 &&
      points.every((p) => /^\d{4}-\d{2}$/.test(String(p.date)));
    const hauteurGraphes = Math.max(
      200,
      Math.min(rapport.regions.length, 14) * 16 + 40,
    );
    this.dessinerCourbePdf(
      doc,
      gauche,
      y,
      largeurGraphe,
      200,
      mensuel ? 'Évolution mensuelle' : 'Évolution sur la période',
      points,
      config.series,
    );
    this.dessinerBarresPdf(
      doc,
      gauche + largeurGraphe + ecartGraphe,
      y,
      largeurGraphe,
      hauteurGraphes,
      rapport.regions,
      config.barre,
    );
    y += hauteurGraphes + 12;

    // ── Tableau régional ──────────────────────────────────────────────────
    y = this.dessinerTableauPdf(doc, gauche, y, largeur, rapport.regions, [
      'region',
      ...config.colonnes,
    ]);

    // ── Méthode ───────────────────────────────────────────────────────────
    y += 10;
    if (y > doc.page.height - MARGE_PDF - 70) {
      doc.addPage();
      y = MARGE_PDF;
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .fillColor(COULEURS_PDF.encre)
      .text('Méthode : ', gauche, y, { continued: true, width: largeur })
      .font('Helvetica')
      .text(config.methode);

    // ── Pied de page sur chaque page ──────────────────────────────────────
    const annee = new Date().getFullYear();
    const pages = doc.bufferedPageRange();
    for (let i = pages.start; i < pages.start + pages.count; i += 1) {
      doc.switchToPage(i);
      const margeBasse = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const yPied = doc.page.height - 34;
      doc
        .moveTo(gauche, yPied - 6)
        .lineTo(gauche + largeur, yPied - 6)
        .lineWidth(0.5)
        .strokeColor(COULEURS_PDF.bordure)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor(COULEURS_PDF.texte)
        .text(
          `© ${annee} Cabinet PHAOS — Tous droits réservés. PHAOS COOKTRACE — Conception du dispositif, traçabilité et pilotage : Cabinet PHAOS.`,
          gauche,
          yPied,
          { width: largeur - 40, align: 'center', lineBreak: false },
        )
        .text(
          `${i - pages.start + 1}/${pages.count}`,
          gauche + largeur - 30,
          yPied,
          { width: 30, align: 'right', lineBreak: false },
        );
      doc.page.margins.bottom = margeBasse;
    }

    doc.end();
    return termine;
  }

  private dessinerCourbePdf(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    largeur: number,
    hauteur: number,
    titre: string,
    points: Array<Record<string, string | number>>,
    series: Array<{ cle: string; libelle: string; couleur: string }>,
  ): void {
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(COULEURS_PDF.encre)
      .text(titre, x, y, { width: largeur });
    const haut = y + 22;
    if (points.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COULEURS_PDF.texte)
        .text('Aucune donnée sur la période sélectionnée.', x, haut);
      return;
    }
    const legendeH = 14 * Math.ceil(series.length / 2);
    const axeY = 24;
    const zoneX = x + axeY;
    const zoneL = largeur - axeY - 4;
    const zoneH = hauteur - 22 - 16 - legendeH;
    const maximum = Math.max(
      1,
      ...points.flatMap((p) => series.map((s) => Number(p[s.cle]) || 0)),
    );
    const pas = pasGraduation(maximum);
    const plafond = Math.ceil(maximum / pas) * pas;

    doc.font('Helvetica').fontSize(6.5);
    for (let v = 0; v <= plafond; v += pas) {
      const yy = haut + zoneH - (v / plafond) * zoneH;
      doc
        .moveTo(zoneX, yy)
        .lineTo(zoneX + zoneL, yy)
        .lineWidth(0.4)
        .strokeColor(COULEURS_PDF.bordure)
        .stroke();
      doc
        .fillColor(COULEURS_PDF.texte)
        .text(nombrePdf(v), x, yy - 3, { width: axeY - 4, align: 'right' });
    }
    const n = points.length;
    const xPoint = (i: number) =>
      n === 1 ? zoneX + zoneL / 2 : zoneX + (i / (n - 1)) * zoneL;
    const pasEtiquette = Math.max(1, Math.ceil(n / 8));
    points.forEach((p, i) => {
      if (i % pasEtiquette !== 0 && i !== n - 1) return;
      doc
        .fillColor(COULEURS_PDF.texte)
        .text(
          periodePointPdf(String(p.date)),
          xPoint(i) - 20,
          haut + zoneH + 4,
          {
            width: 40,
            align: 'center',
            lineBreak: false,
          },
        );
    });
    for (const serie of series) {
      const coords = points.map((p, i) => [
        xPoint(i),
        haut + zoneH - ((Number(p[serie.cle]) || 0) / plafond) * zoneH,
      ]);
      doc.lineWidth(1.6).strokeColor(serie.couleur);
      coords.forEach(([cx, cy], i) => {
        if (i === 0) doc.moveTo(cx, cy);
        else doc.lineTo(cx, cy);
      });
      if (coords.length === 1) {
        doc.circle(coords[0][0], coords[0][1], 1.8).fill(serie.couleur);
      } else {
        doc.stroke();
      }
    }
    // Légende
    const legendeY = haut + zoneH + 18;
    series.forEach((serie, i) => {
      const lx = x + (i % 2) * (largeur / 2);
      const ly = legendeY + Math.floor(i / 2) * 14;
      doc.rect(lx, ly + 1, 7, 7).fill(serie.couleur);
      doc
        .fillColor(COULEURS_PDF.texte)
        .fontSize(7)
        .text(serie.libelle, lx + 11, ly, {
          width: largeur / 2 - 14,
          lineBreak: false,
          ellipsis: true,
        });
    });
  }

  private dessinerBarresPdf(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    largeur: number,
    hauteur: number,
    regions: Array<Record<string, string | number>>,
    barre: { cle: string; libelle: string },
  ): void {
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(COULEURS_PDF.encre)
      .text('Par région', x, y, { width: largeur });
    const haut = y + 22;
    const donnees = regions
      .map((r) => ({
        region: String(r.region ?? ''),
        valeur: Number(r[barre.cle]) || 0,
      }))
      .sort((a, b) => b.valeur - a.valeur)
      .slice(0, 14);
    if (donnees.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COULEURS_PDF.texte)
        .text('Aucune donnée régionale disponible.', x, haut);
      return;
    }
    const etiquetteL = 82;
    const zoneL = largeur - etiquetteL - 30;
    const zoneH = hauteur - 22 - 14;
    const ligneH = Math.min(18, zoneH / donnees.length);
    const barreH = Math.max(4, ligneH * 0.65);
    const maximum = Math.max(1, ...donnees.map((d) => d.valeur));
    donnees.forEach((d, i) => {
      const ly = haut + i * ligneH;
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor(COULEURS_PDF.texte)
        .text(d.region, x, ly + (ligneH - 7) / 2, {
          width: etiquetteL - 6,
          align: 'right',
          lineBreak: false,
          ellipsis: true,
        });
      const l = Math.max(1, (d.valeur / maximum) * zoneL);
      doc
        .rect(x + etiquetteL, ly + (ligneH - barreH) / 2, l, barreH)
        .fill(COULEURS_PDF.orangeGraphe);
      doc
        .fillColor(COULEURS_PDF.encre)
        .text(
          nombrePdf(d.valeur),
          x + etiquetteL + l + 4,
          ly + (ligneH - 7) / 2,
          {
            width: 30,
            lineBreak: false,
          },
        );
    });
    doc
      .font('Helvetica')
      .fontSize(6.5)
      .fillColor(COULEURS_PDF.texte)
      .text(barre.libelle, x + etiquetteL, haut + donnees.length * ligneH + 4, {
        width: zoneL,
        lineBreak: false,
      });
  }

  /** Tableau régional avec en-tête grisé ; renvoie l'ordonnée de fin. */
  private dessinerTableauPdf(
    doc: PDFKit.PDFDocument,
    x: number,
    y: number,
    largeur: number,
    regions: Array<Record<string, string | number>>,
    colonnes: string[],
  ): number {
    const ligneH = 18;
    const premiereL = largeur * 0.34;
    const autreL = (largeur - premiereL) / Math.max(1, colonnes.length - 1);
    const largeurCol = (i: number) => (i === 0 ? premiereL : autreL);
    const xCol = (i: number) =>
      x + (i === 0 ? 0 : premiereL + (i - 1) * autreL);
    const basPage = () => doc.page.height - MARGE_PDF - 30;

    const entete = (yy: number) => {
      doc.rect(x, yy, largeur, ligneH).fill(COULEURS_PDF.fondDoux);
      colonnes.forEach((cle, i) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.5)
          .fillColor(COULEURS_PDF.encre)
          .text(LABELS_KPI_PDF[cle] ?? cle, xCol(i) + 6, yy + 5, {
            width: largeurCol(i) - 12,
            lineBreak: false,
            ellipsis: true,
          });
      });
      return yy + ligneH;
    };

    if (y + ligneH * 2 > basPage()) {
      doc.addPage();
      y = MARGE_PDF;
    }
    y = entete(y);
    if (regions.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(COULEURS_PDF.texte)
        .text('Aucune donnée régionale sur la période.', x + 6, y + 5);
      return y + ligneH;
    }
    for (const region of regions) {
      if (y + ligneH > basPage()) {
        doc.addPage();
        y = entete(MARGE_PDF);
      }
      colonnes.forEach((cle, i) => {
        const valeur = region[cle];
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(COULEURS_PDF.encre)
          .text(
            cle === 'region'
              ? String(valeur ?? '')
              : valeurKpiPdf(cle, Number(valeur) || 0),
            xCol(i) + 6,
            y + 5,
            { width: largeurCol(i) - 12, lineBreak: false, ellipsis: true },
          );
      });
      doc
        .moveTo(x, y + ligneH)
        .lineTo(x + largeur, y + ligneH)
        .lineWidth(0.4)
        .strokeColor(COULEURS_PDF.bordure)
        .stroke();
      y += ligneH;
    }
    return y;
  }
}
