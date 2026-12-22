import { useCallback, useEffect, useState } from 'react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import {
  obtenirRapportObjectifsDistribution,
  telechargerCsvObjectifsDistribution,
  type ObjectifsDistributionRapport,
  type StatutCouleurObjectif,
} from '../../services/reports.api';

const BADGE_COULEUR: Record<StatutCouleurObjectif, { bg: string; fg: string; label: string }> = {
  rouge: { bg: 'rgba(220, 38, 38, 0.14)', fg: '#b91c1c', label: 'ROUGE — Retard' },
  orange: { bg: 'rgba(234, 88, 12, 0.14)', fg: '#c2410c', label: 'ORANGE — Échéance proche' },
  vert: { bg: 'rgba(22, 163, 74, 0.14)', fg: '#15803d', label: 'VERT — Dans les temps' },
};

export default function SuperadminReportPage() {
  const [rapport, setRapport] = useState<ObjectifsDistributionRapport>({
    resume: {
      total_lignes: 0,
      total_rouge: 0,
      total_orange: 0,
      total_vert: 0,
      total_cible: 0,
      total_realise: 0,
      total_ecart: 0,
    },
    items: [],
  });
  const [statut, setStatut] = useState<StatutCouleurObjectif | ''>('');
  const [region, setRegion] = useState('');
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const charger = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await obtenirRapportObjectifsDistribution({
        includeCompleted,
        statut,
        region,
      });
      setRapport(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement du rapport impossible.');
    } finally {
      setLoading(false);
    }
  }, [includeCompleted, statut, region]);

  useEffect(() => {
    void charger();
  }, [charger]);

  const exporterCsv = async () => {
    setExporting(true);
    setError('');
    try {
      await telechargerCsvObjectifsDistribution({ includeCompleted, statut, region });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export CSV impossible.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <WorkspaceLayout tag="· COOKTRACE — Rapport Superadmin">
      <header className="page-heading">
        <div>
          <h1>Objectifs de distribution par région</h1>
          <p className="sub">
            Suivi Superadmin des projets et régions n&apos;ayant pas encore atteint leur quota de foyers, croisé avec les délais.
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => void charger()} disabled={loading}>
            Actualiser
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void exporterCsv()}
            disabled={exporting || loading}
          >
            {exporting ? 'Export…' : 'Exporter CSV'}
          </button>
        </div>
      </header>

      {error && <div role="alert" className="section-error">{error}</div>}

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div className="card" style={{ padding: 14 }}>
          <small className="cell-secondary">Régions en alerte Rouge</small>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--danger-text)' }}>
            {rapport.resume.total_rouge}
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <small className="cell-secondary">Régions en alerte Orange</small>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--chip-orange-text)' }}>
            {rapport.resume.total_orange}
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <small className="cell-secondary">Cible totale (lignes affichées)</small>
          <div style={{ fontSize: 22, fontWeight: 700 }}>
            {rapport.resume.total_cible.toLocaleString('fr-FR')}
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <small className="cell-secondary">Réalisé / Écart restant</small>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            {rapport.resume.total_realise.toLocaleString('fr-FR')} /{' '}
            <span style={{ color: 'var(--danger-text)' }}>
              -{rapport.resume.total_ecart.toLocaleString('fr-FR')}
            </span>
          </div>
        </div>
      </section>

      <section className="card" style={{ padding: 14, marginBottom: 16 }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <label className="field" style={{ margin: 0, minWidth: 200 }}>
            Statut couleur
            <select
              value={statut}
              onChange={(e) => setStatut(e.target.value as StatutCouleurObjectif | '')}
            >
              <option value="">Tous</option>
              <option value="rouge">Rouge (Retard)</option>
              <option value="orange">Orange (Échéance proche)</option>
              <option value="vert">Vert (Dans les temps)</option>
            </select>
          </label>
          <label className="field" style={{ margin: 0, minWidth: 220 }}>
            Région
            <input
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="Filtrer par région…"
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginTop: 18 }}>
            <input
              type="checkbox"
              checked={includeCompleted}
              onChange={(e) => setIncludeCompleted(e.target.checked)}
            />
            Inclure les régions déjà à 100 %
          </label>
        </div>
      </section>

      <section className="card table-card" aria-label="Objectifs de distribution par région">
        <div className="section-heading">
          <h2>Suivi des quotas ({rapport.items.length})</h2>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Projet</th>
                <th>Institution</th>
                <th>Région</th>
                <th>Cible</th>
                <th>Réalisé</th>
                <th>Écart</th>
                <th>Taux</th>
                <th>Date limite</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {rapport.items.map((item) => {
                const badge = BADGE_COULEUR[item.statut_couleur];
                return (
                  <tr key={`${item.projet_id}-${item.region}`}>
                    <td className="strong-cell">{item.projet_titre}</td>
                    <td>{item.nom_bailleur || item.nom_ministere || '—'}</td>
                    <td>{item.region}</td>
                    <td>{item.quota_foyers.toLocaleString('fr-FR')}</td>
                    <td>{item.foyers_distribues.toLocaleString('fr-FR')}</td>
                    <td style={{ fontWeight: 600, color: item.ecart_restant > 0 ? '#b91c1c' : '#15803d' }}>
                      {item.ecart_restant.toLocaleString('fr-FR')}
                    </td>
                    <td>{item.taux_realisation.toFixed(1)} %</td>
                    <td>
                      {item.date_fin_distribution
                        ? new Date(item.date_fin_distribution).toLocaleDateString('fr-FR')
                        : '—'}
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '3px 8px',
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 600,
                          background: badge.bg,
                          color: badge.fg,
                        }}
                        title={item.libelle_delai}
                      >
                        {badge.label}
                      </span>
                      <small className="cell-secondary">{item.libelle_delai}</small>
                    </td>
                  </tr>
                );
              })}
              {!loading && rapport.items.length === 0 && (
                <tr>
                  <td colSpan={9} className="empty-cell">
                    Aucun objectif en retard ou incomplet pour ces critères.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={9} className="empty-cell">
                    Chargement du rapport…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </WorkspaceLayout>
  );
}
