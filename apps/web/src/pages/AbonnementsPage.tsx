import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import KpiCard from '../components/ui/KpiCard';
import Modal from '../components/ui/Modal';
import TablePagination from '../components/ui/TablePagination';
import { SubscriptionProgressGauge } from '../components/subscription/SubscriptionProgressGauge';
import { usePagination } from '../hooks/usePagination';
import {
  abonnementsService,
  type AbonnementItem,
  type StatutAbonnement,
} from '../services/abonnements.service';

const ROLE_LABELS: Record<string, string> = {
  RESPONSABLE_ENTREPRISE: 'Responsable entreprise',
  MINISTERE: 'Ministère',
};

const FILTRES = [
  { id: 'tous', label: 'Tous' },
  { id: 'actif', label: 'Actifs' },
  { id: 'expire', label: 'Expirés' },
  { id: 'suspendu', label: 'Suspendus' },
] as const;

function formaterDate(dateIso?: string | null): string {
  if (!dateIso) return '—';
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return dateIso;
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(d);
}

function nomClient(abo: AbonnementItem): string {
  const u = abo.utilisateur;
  if (!u) return abo.utilisateur_id;
  return `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.username;
}

function PastilleStatut({ statut }: { statut: StatutAbonnement }) {
  if (statut === 'actif') {
    return (
      <span className="status-pill green">
        <CheckCircle2 size={12} aria-hidden="true" style={{ marginRight: 5 }} />
        Actif
      </span>
    );
  }
  if (statut === 'suspendu') {
    return (
      <span className="status-pill amber">
        <ShieldAlert size={12} aria-hidden="true" style={{ marginRight: 5 }} />
        Suspendu
      </span>
    );
  }
  return (
    <span className="status-pill red">
      <XCircle size={12} aria-hidden="true" style={{ marginRight: 5 }} />
      Expiré
    </span>
  );
}

interface Segment {
  label: string;
  value: number;
  color: string;
}

/** Anneau de répartition (SVG pur, sans dépendance). */
function Donut({ segments, total }: { segments: Segment[]; total: number }) {
  const R = 40;
  const C = 2 * Math.PI * R;
  let cumul = 0;
  return (
    <div className="donut" role="img" aria-label={`Répartition de ${total} abonnements`}>
      <svg viewBox="0 0 100 100">
        <circle className="donut__track" cx="50" cy="50" r={R} />
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * C;
              const offset = cumul;
              cumul += len;
              return (
                <circle
                  key={s.label}
                  className="donut__seg"
                  cx="50"
                  cy="50"
                  r={R}
                  stroke={s.color}
                  strokeDasharray={`${len} ${C - len}`}
                  strokeDashoffset={-offset}
                />
              );
            })}
      </svg>
      <div className="donut__center">
        <strong>{total}</strong>
        <span>Total</span>
      </div>
    </div>
  );
}

export const AbonnementsPage: React.FC = () => {
  const [abonnements, setAbonnements] = useState<AbonnementItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statutFiltre, setStatutFiltre] = useState<StatutAbonnement | 'tous'>('tous');
  const [recherche, setRecherche] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cible, setCible] = useState<AbonnementItem | null>(null);
  const [enCours, setEnCours] = useState<boolean>(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setAbonnements(await abonnementsService.getAbonnements());
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Impossible de charger la liste des abonnements clients.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const confirmer = async () => {
    if (!cible) return;
    setEnCours(true);
    setErrorMessage(null);
    try {
      const maj = await abonnementsService.reactiverAbonnement(cible.id);
      setAbonnements((prev) => prev.map((a) => (a.id === maj.id ? maj : a)));
      setToastMessage(
        `Abonnement de ${nomClient(maj)} activé à 100% jusqu'au ${formaterDate(maj.date_expiration)} (30 jours).`,
      );
      setCible(null);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erreur lors de la réactivation de l'abonnement.",
      );
      setCible(null);
    } finally {
      setEnCours(false);
    }
  };

  const filtres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return abonnements.filter((item) => {
      if (statutFiltre !== 'tous' && item.statut !== statutFiltre) return false;
      if (!q) return true;
      const u = item.utilisateur;
      return [u?.firstName, u?.lastName, u?.username, u?.email, u?.role, u?.organization?.name, u?.dolibarrTiersId]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [abonnements, statutFiltre, recherche]);

  const stats = useMemo(() => {
    const total = abonnements.length;
    const actifs = abonnements.filter((a) => a.statut === 'actif').length;
    const expires = abonnements.filter((a) => a.statut === 'expire').length;
    const suspendus = abonnements.filter((a) => a.statut === 'suspendu').length;
    const aRenouveler = abonnements.filter(
      (a) => a.statut === 'actif' && (a.pourcentage_restant ?? 0) < 20,
    ).length;
    const moyenne =
      total > 0
        ? Math.round((abonnements.reduce((s, a) => s + (a.pourcentage_restant ?? 0), 0) / total) * 10) / 10
        : 0;
    return { total, actifs, expires, suspendus, aRenouveler, moyenne };
  }, [abonnements]);

  const compteurs: Record<string, number> = {
    tous: stats.total,
    actif: stats.actifs,
    expire: stats.expires,
    suspendu: stats.suspendus,
  };

  const pagination = usePagination(filtres, { resetKey: `${statutFiltre}|${recherche}` });

  const segments: Segment[] = [
    { label: 'Actifs', value: stats.actifs, color: 'var(--ok)' },
    { label: 'Expirés', value: stats.expires, color: 'var(--bad)' },
    { label: 'Suspendus', value: stats.suspendus, color: 'var(--warn)' },
  ];

  return (
    <WorkspaceLayout active="dashboard" tag="· Abonnements clients (1 mois)">
      {toastMessage && (
        <div role="status" aria-live="polite" className="toast">
          <CheckCircle2 size={14} style={{ verticalAlign: '-2px', marginRight: 8 }} aria-hidden="true" />
          {toastMessage}
        </div>
      )}

      <header className="page-heading">
        <div>
          <h1>Abonnements clients</h1>
          <p className="sub">
            Cycle mensuel (30 jours) des comptes Responsable entreprise et Ministère.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void charger()} disabled={loading || enCours}>
          <RefreshCw size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      {errorMessage && <div role="alert" className="section-error">{errorMessage}</div>}

      <section className="grid g4" aria-label="Indicateurs">
        <KpiCard label="Total abonnements" value={stats.total} tone="blue" />
        <KpiCard label="Comptes actifs" value={stats.actifs} tone="green" />
        <KpiCard label="Expirés / bloqués" value={stats.expires} tone="red" />
        <KpiCard
          label="Validité moyenne"
          value={`${stats.moyenne}%`}
          tone="orange"
          note={stats.aRenouveler > 0 ? `${stats.aRenouveler} actif(s) sous 20 %` : undefined}
        />
      </section>

      <section className="abo-insights" aria-label="Vue d’ensemble">
        <article className="card">
          <h2>Répartition des abonnements</h2>
          <div className="donut-wrap">
            <Donut segments={segments} total={stats.total} />
            <ul className="legend">
              {segments.map((s) => (
                <li key={s.label}>
                  <i style={{ background: s.color }} />
                  {s.label}
                  <strong>
                    {s.value}
                    {stats.total > 0 && (
                      <span style={{ color: 'var(--muted)', fontWeight: 500 }}>
                        {' '}· {Math.round((s.value / stats.total) * 100)}%
                      </span>
                    )}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        </article>

        <article className="card">
          <h2>Validité moyenne restante</h2>
          <div className="avg-block">
            <div className="avg-block__value">
              {stats.moyenne}%<small>sur 30 jours</small>
            </div>
            <SubscriptionProgressGauge percentage={stats.moyenne} showLabel={false} size="lg" />
            <div className="avg-block__facts">
              <div className="stat"><span>À renouveler</span><strong>{stats.aRenouveler}</strong></div>
              <div className="stat"><span>Bloqués</span><strong>{stats.expires + stats.suspendus}</strong></div>
            </div>
          </div>
        </article>
      </section>

      <section className="card table-card" aria-label="Liste des abonnements">
        <div className="toolbar">
          <div className="seg" role="group" aria-label="Filtrer par statut">
            {FILTRES.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={statutFiltre === f.id}
                onClick={() => setStatutFiltre(f.id)}
              >
                {f.label}
                <span>{compteurs[f.id]}</span>
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher client, email, organisation…"
              aria-label="Rechercher un abonnement"
            />
          </label>
        </div>

        {loading && abonnements.length === 0 ? (
          <div className="empty-state"><strong>Chargement des abonnements…</strong></div>
        ) : filtres.length === 0 ? (
          <div className="empty-state">
            <Search size={32} aria-hidden="true" />
            <strong>Aucun abonnement trouvé</strong>
            <span>Modifiez le filtre ou la recherche.</span>
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Rôle &amp; organisation</th>
                    <th>Cycle</th>
                    <th style={{ minWidth: 190 }}>Validité restante</th>
                    <th>Statut</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pagination.pageItems.map((abo) => {
                    const u = abo.utilisateur;
                    const actif = abo.statut === 'actif';
                    return (
                      <tr key={abo.id}>
                        <td className="who">
                          <strong>{nomClient(abo)}</strong>
                          <small>{u ? `@${u.username} · ${u.email}` : abo.utilisateur_id}</small>
                        </td>
                        <td className="who">
                          <strong>{u?.role ? ROLE_LABELS[u.role.toUpperCase()] ?? u.role : '—'}</strong>
                          <small>
                            {u?.organization?.name ?? 'Sans organisation'}
                            {u?.dolibarrTiersId ? ` · Tiers #${u.dolibarrTiersId}` : ''}
                          </small>
                        </td>
                        <td className="who">
                          <strong>{formaterDate(abo.date_expiration)}</strong>
                          <small>
                            <Clock size={11} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 4 }} />
                            {actif ? `${abo.jours_restants} j restant(s)` : 'Échéance atteinte'}
                          </small>
                        </td>
                        <td>
                          <SubscriptionProgressGauge percentage={actif ? abo.pourcentage_restant : 0} size="sm" />
                        </td>
                        <td><PastilleStatut statut={abo.statut} /></td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className={`btn sm ${actif ? '' : 'ok'}`}
                            onClick={() => setCible(abo)}
                            disabled={enCours}
                            title="Réactiver pour une nouvelle période de 30 jours"
                          >
                            <Sparkles size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
                            {actif ? 'Renouveler' : 'Activer'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination {...pagination} onPageChange={pagination.setPage} libelle="abonnements" />
          </>
        )}
      </section>

      {cible && (
        <Modal
          title="Confirmer l’activation de l’abonnement"
          onClose={() => {
            if (!enCours) setCible(null);
          }}
          closeOnBackdrop={!enCours}
          showClose={!enCours}
        >
          <p style={{ marginTop: 0 }}>
            Réactiver l’abonnement de <strong>{nomClient(cible)}</strong>
            {cible.utilisateur?.email ? ` (${cible.utilisateur.email})` : ''} ?
          </p>
          <ul className="confirm-list">
            <li>Le statut passera immédiatement à <strong>Actif</strong></li>
            <li>Le compteur sera réinitialisé à <strong>100%</strong> pour <strong>30 jours</strong></li>
            <li>Le blocage éventuel de l’interface client sera levé</li>
          </ul>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setCible(null)} disabled={enCours}>
              Annuler
            </button>
            <button type="button" className="btn ok" onClick={() => void confirmer()} disabled={enCours}>
              {enCours ? 'Activation…' : 'Confirmer et activer'}
            </button>
          </div>
        </Modal>
      )}
    </WorkspaceLayout>
  );
};

export default AbonnementsPage;
