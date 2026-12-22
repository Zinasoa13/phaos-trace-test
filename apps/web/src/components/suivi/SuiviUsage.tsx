import Badge from '../ui/Badge';
import { etatSuivi, type SuiviUsageResume } from './suiviUsage.utils';

export function Etoiles({ valeur }: { valeur: number }) {
  return (
    <span aria-label={`Satisfaction ${valeur} sur 5`} style={{ color: '#F59E0B', letterSpacing: 1 }}>
      {'★'.repeat(valeur)}
      <span style={{ color: 'var(--line)' }}>{'★'.repeat(Math.max(0, 5 - valeur))}</span>
    </span>
  );
}

/** Dernier suivi (badge couleur, étoiles, date) ou « Jamais suivi ». */
export function ResumeSuivi({ suivis }: { suivis: SuiviUsageResume[] }) {
  const dernier = suivis[0];
  if (!dernier) return <Badge tone="grey">Jamais suivi</Badge>;
  const etat = etatSuivi(dernier);
  return (
    <div style={{ display: 'grid', gap: 3 }}>
      <Badge tone={etat.tone}>{etat.libelle}</Badge>
      <span style={{ fontSize: 11, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
        <Etoiles valeur={dernier.satisfaction_etoiles} /> ·{' '}
        {new Date(dernier.date_suivi).toLocaleDateString('fr-FR')}
        {suivis.length > 1 ? ` · ${suivis.length} suivis` : ''}
      </span>
    </div>
  );
}

/** Liste chronologique (plus récent d'abord) des suivis d'usage. */
export function ListeSuivis({ suivis, sujet }: { suivis: SuiviUsageResume[]; sujet: string }) {
  if (suivis.length === 0) {
    return (
      <p style={{ margin: 0, color: 'var(--muted)' }}>
        Aucun suivi d'usage n'a encore été réalisé chez {sujet}.
      </p>
    );
  }
  return (
    <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
      {suivis.map((suivi) => {
        const etat = etatSuivi(suivi);
        return (
          <li
            key={suivi.id}
            style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '8px 10px', display: 'grid', gap: 4 }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <strong>
                {new Date(suivi.date_suivi).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
              </strong>
              <Badge tone={etat.tone}>{etat.libelle}</Badge>
              <Etoiles valeur={suivi.satisfaction_etoiles} />
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              Foyer {suivi.numero_serie ?? '—'} · Agent {suivi.agent_nom ?? '—'} ·{' '}
              {suivi.sensibilisation_realisee ? 'Sensibilisation réalisée' : 'Sans sensibilisation'}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
