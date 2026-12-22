import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

export function KpiCards({
  kpis,
  cles,
}: {
  kpis: Record<string, number>;
  cles: string[];
}) {
  return (
    <section
      aria-label="Indicateurs clés"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
        gap: 12,
      }}
    >
      {cles.map((cle) => {
        const valeur = kpis[cle];
        if (typeof valeur !== 'number') return null;
        return (
          <div className="card" key={cle} style={{ padding: 14 }}>
            <small className="cell-secondary">{LABELS_KPI[cle] ?? cle}</small>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>
              {formaterValeurKpi(cle, valeur)}
            </div>
          </div>
        );
      })}
    </section>
  );
}

export function ReportLineChart({
  titre,
  points,
  series,
}: {
  titre: string;
  points: UnifiedReportPoint[];
  series: Record<string, ReportSerie>;
}) {
  return (
    <section className="card" style={{ padding: 16, minWidth: 0 }}>
      <h2 style={{ marginTop: 0, fontSize: 16 }}>{titre}</h2>
      <div style={{ height: 280 }}>
        {points.length === 0 ? (
          <p className="cell-secondary">Aucune donnée sur la période sélectionnée.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={points}
              margin={{ top: 8, right: 12, bottom: 8, left: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              {Object.entries(series).map(([cle, config]) => (
                <Line
                  key={cle}
                  type="monotone"
                  dataKey={cle}
                  name={config.label}
                  stroke={config.color}
                  strokeWidth={2}
                  dot={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

export function RegionalBarChart({
  titre,
  data,
  series,
  regionSelectionnee,
  onSelectRegion,
}: {
  titre: string;
  data: UnifiedReportRegion[];
  series: ReportBarSerie[];
  regionSelectionnee: string;
  onSelectRegion: (region: string) => void;
}) {
  const selectionnerDepuisPayload = (payload: unknown) => {
    if (
      payload &&
      typeof payload === 'object' &&
      'region' in payload &&
      typeof payload.region === 'string'
    ) {
      onSelectRegion(payload.region);
    }
  };

  return (
    <section className="card" style={{ padding: 16 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 8,
          justifyContent: 'space-between',
          alignItems: 'baseline',
        }}
      >
        <h2 style={{ marginTop: 0, fontSize: 16 }}>{titre}</h2>
        <small className="cell-secondary">
          {regionSelectionnee
            ? `Région filtrée : ${regionSelectionnee}`
            : 'Cliquez sur une barre pour filtrer la vue'}
        </small>
      </div>
      {data.length === 0 ? (
        <p className="cell-secondary">Aucune donnée régionale disponible.</p>
      ) : (
        <div style={{ height: 320 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              onClick={(event) =>
                selectionnerDepuisPayload(
                  (
                    event as {
                      activePayload?: Array<{ payload?: unknown }>;
                    } | null
                  )?.activePayload?.[0]?.payload,
                )
              }
              margin={{ top: 8, right: 12, bottom: 45, left: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="region"
                angle={-25}
                textAnchor="end"
                interval={0}
                height={60}
              />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              {series.map((serie) => (
                <Bar
                  key={serie.key}
                  dataKey={serie.key}
                  name={serie.label}
                  fill={serie.color}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export function RegionTable({ regions }: { regions: UnifiedReportRegion[] }) {
  if (regions.length === 0) return null;
  return (
    <section className="card table-card" aria-label="Données détaillées par région">
      <div className="section-heading">
        <h2>Détail régional</h2>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {Object.keys(regions[0]).map((cle) => (
                <th key={cle}>{LABELS_KPI[cle] ?? cle}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {regions.map((region) => (
              <tr key={region.region}>
                {Object.entries(region).map(([cle, valeur]) => (
                  <td key={cle}>
                    {typeof valeur === 'number'
                      ? valeur.toLocaleString('fr-FR')
                      : valeur}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
