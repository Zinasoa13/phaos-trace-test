import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader';
import KpiCard from '../components/ui/KpiCard';
import AnomaliesTable from '../components/alertes/AnomaliesTable';
import {
  listerAlertesDistribution,
  type AlertesDistribution,
} from '../services/projets.api';

const EMPTY_ALERTES: AlertesDistribution = {
  alertes: [],
  kpis: { retard: 0, approche_echeance: 0, ecart_quota: 0 },
};

const LABELS: Record<string, string> = {
  RETARD_PROJET_DISTRIBUTION: 'Retard de projet distribution',
  APPROCHE_ECHEANCE_PROJET_DISTRIBUTION: 'Approche - échéance de projet distribution',
  ECART_QUOTA_DISTRIBUTION: 'Écart quota de distribution',
};

const PRIORITE_GRAVITE: Record<string, number> = {
  CRITIQUE: 3,
  ELEVEE: 2,
  MOYENNE: 1,
};

export default function AlertesSection() {
  const [donnees, setDonnees] = useState<AlertesDistribution>(EMPTY_ALERTES);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const alertesTriees = [...donnees.alertes].sort(
    (a, b) => (PRIORITE_GRAVITE[b.niveau_gravite] ?? 0) - (PRIORITE_GRAVITE[a.niveau_gravite] ?? 0),
  );

  const actualiser = useCallback(async () => {
    setChargement(true);
    try {
      setDonnees(await listerAlertesDistribution());
      setErreur('');
    } catch (error) {
      setErreur(error instanceof Error ? error.message : 'Impossible de charger les alertes distribution.');
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void actualiser();
  }, [actualiser]);

  return (
    <>
      <PageHeader
        title="Centre d’alertes"
        subtitle="Suivi des retards, échéances et écarts de quota de distribution"
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
        <button type="button" className="btn" onClick={() => void actualiser()} disabled={chargement}>
          {chargement ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>
      {erreur && <p role="alert" style={{ color: 'var(--danger-text)' }}>{erreur}</p>}

      <div className="grid g3">
        <KpiCard
          tone="red"
          label="Retard de projet distribution"
          value={donnees.kpis.retard}
          note="Quota non atteint après échéance"
        />
        <KpiCard
          tone="orange"
          label="Approche - échéance de projet distribution"
          value={donnees.kpis.approche_echeance}
          note="Échéance proche, quota incomplet"
        />
        <KpiCard
          tone="orange"
          label="Écart quota de distribution"
          value={donnees.kpis.ecart_quota}
          note="Régions dont le quota reste incomplet"
        />
      </div>

      {donnees.alertes.length > 0 && (
        <section className="card" style={{ marginTop: 16, overflowX: 'auto' }}>
          <h2>Projets et régions concernés</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 680 }}>
            <thead>
              <tr>
                {['Alerte', 'Projet', 'Région', 'Distribués / quota', 'Écart', 'Gravité'].map((titre) => (
                  <th key={titre} scope="col" style={{ textAlign: 'left', padding: 10, borderBottom: '1px solid var(--line)' }}>
                    {titre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {alertesTriees.map((alerte, index) => {
                const couleur = alerte.couleur === 'rouge'
                  ? { background: 'var(--chip-red-bg)', color: 'var(--chip-red-text)' }
                  : alerte.couleur === 'jaune'
                    ? { background: 'var(--chip-amber-bg)', color: 'var(--chip-amber-text)' }
                    : { background: 'var(--chip-orange-bg)', color: 'var(--chip-orange-text)' };
                return (
                  <tr key={`${alerte.projet_id}-${alerte.region}-${alerte.type}-${index}`}>
                    <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>{LABELS[alerte.type]}</td>
                    <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>{alerte.projet}</td>
                    <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>{alerte.region}</td>
                    <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
                      {alerte.foyers_distribues} / {alerte.quota_cible}
                    </td>
                    <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>{alerte.ecart_quota}</td>
                    <td style={{ padding: 10, borderBottom: '1px solid var(--line)' }}>
                      <span style={{ ...couleur, padding: '4px 8px', borderRadius: 999, fontSize: 12, fontWeight: 700 }}>
                        {alerte.niveau_gravite} · {alerte.couleur.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
      {!chargement && donnees.alertes.length === 0 && !erreur && (
        <p className="sub">Aucune alerte de distribution active.</p>
      )}

      <AnomaliesTable />
    </>
  );
}
