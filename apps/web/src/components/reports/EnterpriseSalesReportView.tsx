import type {
  UnifiedReportData,
  UnifiedReportRegion,
} from '../../services/reports.service';
import ReportDocument, { type ReportDocumentConfig } from './ReportDocument';
import type { ReportSerie } from './unifiedReportConfig';

const KPIS_VENTES = [
  'ventes_effectuees',
  'distributions_effectuees',
  'chiffre_affaires_encaisse',
  'recettes_declarees_subventionnees',
  'menages_statut_vente_validee',
  'menages_total_vente',
  'revendeurs_enregistres',
  'sav_retours',
  'sav_rebuts',
];

const SERIES_VENTES_PAR_CANAL: Record<string, ReportSerie> = {
  vente_menage_agent: { label: 'Vente finale (agent)', color: '#f26a10' },
  vente_revendeur: { label: 'Vente à revendeur', color: '#1272c8' },
  vente_client_final: { label: 'Vente finale par revendeur', color: '#16a34a' },
};

const SERIES_DISTRIBUTIONS: Record<string, ReportSerie> = {
  distributions_effectuees: { label: 'Total distributions', color: '#f26a10' },
  distributions_gratuites: { label: 'Gratuites', color: '#16a34a' },
  distributions_subventionnees: { label: 'Subventionnées', color: '#1272c8' },
};

export default function EnterpriseSalesReportView({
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
    titre: 'Rapport des ventes et résultats — Entreprise',
    kpis: KPIS_VENTES,
    kpiValide: 'menages_statut_vente_validee',
    courbe: {
      points: rapport.linecharts.ventes_par_canal ?? [],
      series: SERIES_VENTES_PAR_CANAL,
    },
    courbeSecondaire: {
      titre: 'Mouvements de distribution',
      points: rapport.linecharts.distributions_effectuees ?? [],
      series: SERIES_DISTRIBUTIONS,
    },
    barre: { key: 'ventes_effectuees', label: 'Ventes effectuées', color: '#f26a10' },
    colonnes: ['ventes_effectuees', 'menages_statut_vente_validee'],
    methode: (
      <>
        une vente est comptée à son enregistrement terrain (vente finale par agent, vente à
        revendeur, vente finale par revendeur). Le chiffre d’affaires ne retient que les ventes au
        statut de paiement « payé ». Les recettes déclarées ne concernent que les distributions du canal
        subventionné. Un ménage est compté « validé » uniquement après validation de
        sa vente. Les retours et rebuts SAV portent sur la période et le périmètre filtrés. Aucun
        impact environnemental n’est déduit automatiquement des ventes.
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
