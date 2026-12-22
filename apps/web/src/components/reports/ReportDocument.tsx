import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import KpiCard from '../ui/KpiCard';
import type {
  UnifiedReportPoint,
  UnifiedReportRegion,
} from '../../services/reports.service';
import {
  formaterValeurKpi,
  LABELS_KPI,
  type ReportBarSerie,
  type ReportSerie,
} from './unifiedReportConfig';

const MOIS_COURTS = [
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

/** « 2026-05 » → « mai 26 », « 2026-05-14 » → « 14/05 ». */
export function libellePeriodePoint(date: string): string {
  const mois = /^(\d{4})-(\d{2})$/.exec(date);
  if (mois) {
    return `${MOIS_COURTS[Number(mois[2]) - 1] ?? mois[2]} ${mois[1].slice(2)}`;
  }
  const jour = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (jour) return `${jour[3]}/${jour[2]}`;
  return date;
}

export function seriesMensuelles(points: UnifiedReportPoint[]): boolean {
  return points.length > 0 && points.every((p) => /^\d{4}-\d{2}$/.test(p.date));
}

export interface ReportDocumentConfig {
  titre: string;
  /** Clés de KPI affichées, dans l'ordre. */
  kpis: string[];
  /** KPI mis en avant (bordure verte). */
  kpiValide?: string;
  courbe: { points: UnifiedReportPoint[]; series: Record<string, ReportSerie> };
  /** Courbe supplémentaire affichée sous le bloc courbe / régions (ex. distributions). */
  courbeSecondaire?: {
    titre: string;
    points: UnifiedReportPoint[];
    series: Record<string, ReportSerie>;
  };
  /** Série principale du graphique « Par région ». */
  barre: ReportBarSerie;
  /** Colonnes du tableau régional (hors « region »). */
  colonnes: string[];
  methode: ReactNode;
}

interface ReportDocumentProps {
  config: ReportDocumentConfig;
  rapport: { kpis: Record<string, number> };
  regions: UnifiedReportRegion[];
  periode: string;
  perimetre: string;
  regionSelectionnee: string;
  onSelectRegion: (region: string) => void;
}

function ReportLineChartDocument({
  points,
  series,
}: {
  points: UnifiedReportPoint[];
  series: Record<string, ReportSerie>;
}) {
  if (points.length === 0) {
    return (
      <p className="cell-secondary" style={{ fontSize: 12 }}>
        Aucune donnée sur la période sélectionnée.
      </p>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="date" fontSize={10} tickFormatter={libellePeriodePoint} />
        <YAxis fontSize={10} allowDecimals={false} />
        <Tooltip labelFormatter={(label) => libellePeriodePoint(String(label))} />
        <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
        {Object.entries(series).map(([cle, serie]) => (
          <Line
            key={cle}
            dataKey={cle}
            name={serie.label}
            stroke={serie.color}
            type="monotone"
            strokeWidth={2}
            dot={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

function ReportRegionBarsDocument({
  regions,
  serie,
  regionSelectionnee,
  onSelectRegion,
}: {
  regions: UnifiedReportRegion[];
  serie: ReportBarSerie;
  regionSelectionnee: string;
  onSelectRegion: (region: string) => void;
}) {
  if (regions.length === 0) {
    return (
      <p className="cell-secondary" style={{ fontSize: 12 }}>
        Aucune donnée régionale disponible.
      </p>
    );
  }
  const donnees = [...regions]
    .map((r) => ({ region: r.region, valeur: Number(r[serie.key]) || 0 }))
    .sort((a, b) => b.valeur - a.valeur);
  return (
    <ResponsiveContainer width="100%" height={Math.max(200, donnees.length * 26)}>
      <BarChart data={donnees} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
        <XAxis type="number" fontSize={10} allowDecimals={false} />
        <YAxis type="category" dataKey="region" fontSize={10} width={110} />
        <Tooltip formatter={(valeur) => [Number(valeur).toLocaleString('fr-FR'), serie.label]} />
        <Bar
          dataKey="valeur"
          name={serie.label}
          cursor="pointer"
          onClick={(entree) => {
            const region = (entree as { region?: unknown }).region;
            if (typeof region === 'string') onSelectRegion(region);
          }}
        >
          {donnees.map((d) => (
            <Cell
              key={d.region}
              fill={serie.color}
              fillOpacity={regionSelectionnee && regionSelectionnee !== d.region ? 0.35 : 1}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function ReportDocument({
  config,
  rapport,
  regions,
  periode,
  perimetre,
  regionSelectionnee,
  onSelectRegion,
}: ReportDocumentProps) {
  const genereLe = new Date().toLocaleDateString('fr-FR');
  const annee = new Date().getFullYear();
  const titreCourbe = seriesMensuelles(config.courbe.points)
    ? 'Évolution mensuelle'
    : 'Évolution sur la période';

  return (
    <article className="card report-document">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <small style={{ color: 'var(--orange)', fontWeight: 700 }}>PHAOS COOKTRACE</small>
          <h2 style={{ fontSize: 18, margin: 0 }}>{config.titre}</h2>
          <small>
            Période : {periode} · Périmètre : {perimetre} · Généré le {genereLe}
          </small>
        </div>
        <span className="btn" aria-hidden="true">
          PHAOS
        </span>
      </div>

      {regionSelectionnee && (
        <div className="report-filter no-print" role="status">
          <span>
            Les indicateurs ci-dessous sont filtrés sur la région <strong>{regionSelectionnee}</strong>.
          </span>
          <button type="button" className="btn sm" onClick={() => onSelectRegion(regionSelectionnee)}>
            Retirer le filtre
          </button>
        </div>
      )}

      <div className="grid g4" style={{ marginTop: 14 }}>
        {config.kpis
          .filter((cle) => typeof rapport.kpis[cle] === 'number')
          .map((cle) => (
            <KpiCard
              key={cle}
              label={LABELS_KPI[cle] ?? cle}
              value={formaterValeurKpi(cle, rapport.kpis[cle])}
              tone={cle === config.kpiValide ? 'green' : undefined}
            />
          ))}
      </div>

      <div className="grid g2" style={{ margin: '16px 0' }}>
        <div style={{ minWidth: 0 }}>
          <h2>{titreCourbe}</h2>
          <ReportLineChartDocument points={config.courbe.points} series={config.courbe.series} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2>Par région</h2>
            <small className="cell-secondary no-print">
              {regionSelectionnee
                ? `Filtrée : ${regionSelectionnee} (cliquer pour retirer)`
                : 'Cliquer sur une barre pour filtrer'}
            </small>
          </div>
          <ReportRegionBarsDocument
            regions={regions}
            serie={config.barre}
            regionSelectionnee={regionSelectionnee}
            onSelectRegion={onSelectRegion}
          />
        </div>
      </div>

      {config.courbeSecondaire && (
        <div style={{ margin: '0 0 16px', minWidth: 0 }}>
          <h2>
            {config.courbeSecondaire.titre}
            {seriesMensuelles(config.courbeSecondaire.points) ? ' — évolution mensuelle' : ''}
          </h2>
          <ReportLineChartDocument
            points={config.courbeSecondaire.points}
            series={config.courbeSecondaire.series}
          />
        </div>
      )}

      <div className="table-scroll">
        <table>
          <thead style={{ background: 'var(--soft)' }}>
            <tr>
              <th>Région</th>
              {config.colonnes.map((cle) => (
                <th key={cle}>{LABELS_KPI[cle] ?? cle}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {regions.length === 0 ? (
              <tr>
                <td colSpan={config.colonnes.length + 1} className="cell-secondary">
                  Aucune donnée régionale sur la période.
                </td>
              </tr>
            ) : (
              regions.map((region) => (
                <tr
                  key={region.region}
                  style={
                    region.region === regionSelectionnee
                      ? { background: 'var(--peach)' }
                      : undefined
                  }
                >
                  <td>{region.region}</td>
                  {config.colonnes.map((cle) => (
                    <td key={cle}>{formaterValeurKpi(cle, Number(region[cle]) || 0)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <p style={{ fontSize: 10 }}>
        <b>Méthode :</b> {config.methode}
      </p>

      <footer
        style={{
          borderTop: '1px solid var(--line)',
          marginTop: 12,
          paddingTop: 8,
          fontSize: 10,
          color: 'var(--muted)',
          textAlign: 'center',
        }}
      >
        © {annee} Cabinet PHAOS — Tous droits réservés. PHAOS COOKTRACE — Conception du dispositif,
        traçabilité et pilotage : Cabinet PHAOS.
      </footer>
    </article>
  );
}
