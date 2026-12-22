import type {
  UnifiedReportData,
  UnifiedReportRegion,
} from '../../services/reports.service';
import ReportDocument, { type ReportDocumentConfig } from './ReportDocument';
import type { ReportSerie } from './unifiedReportConfig';

const KPIS_DISTRIBUTIONS = [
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
];

const SERIES_PROGRESSION: Record<string, ReportSerie> = {
  distributions_cumulees: { label: 'Distributions cumulées', color: '#f26a10' },
  cible_quota: { label: 'Trajectoire cible du quota', color: '#1272c8' },
};

export default function MinistryDistributionReportView({
  rapport,
  regions,
  regionSelectionnee,
  onSelectRegion,
  periode,
  perimetre,
}: {
  rapport: UnifiedReportData;
  regions: UnifiedReportRegion[];
  regionSelectionnee: string;
  onSelectRegion: (region: string) => void;
  periode: string;
  perimetre: string;
}) {
  const config: ReportDocumentConfig = {
    titre: 'Rapport consolidé des distributions — Ministère',
    kpis: KPIS_DISTRIBUTIONS,
    kpiValide: 'menages_statut_distribution_validee',
    courbe: {
      points: rapport.linecharts.progression_quota ?? [],
      series: SERIES_PROGRESSION,
    },
    barre: {
      key: 'distributions_effectuees',
      label: 'Distributions effectuées',
      color: '#f26a10',
    },
    colonnes: ['quota_foyers', 'distributions_effectuees', 'ecart_distribution_quota'],
    methode: (
      <>
        les distributions gratuites et subventionnées sont comptées à leur enregistrement terrain
        et rapportées au quota de foyers des projets du périmètre. Un ménage est compté « validé »
        uniquement après validation de sa distribution. Les recettes déclarées ne concernent que le
        canal subventionné. Les retours, rebuts et incidents signalés (suivi d’usage des ménages)
        portent sur les foyers distribués dans les projets du périmètre, sur la période filtrée et la
        région de distribution du foyer. Aucun impact environnemental n’est déduit automatiquement des
        distributions.
      </>
    ),
  };

  return (
    <ReportDocument
      config={config}
      rapport={rapport}
      regions={regions}
      periode={periode}
      perimetre={perimetre}
      regionSelectionnee={regionSelectionnee}
      onSelectRegion={onSelectRegion}
    />
  );
}
