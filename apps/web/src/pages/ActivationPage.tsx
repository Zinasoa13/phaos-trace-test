import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, Sparkles, UserCheck } from 'lucide-react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import { SubscriptionProgressGauge } from '../components/subscription/SubscriptionProgressGauge';
import {
  subscriptionsService,
  type SubscriptionAdminItem,
} from '../services/subscriptions.service';

type ContactFields = { telephone?: string | null; phone?: string | null };

function getNomClient(item: SubscriptionAdminItem): string {
  const u = item.utilisateur;
  if (!u) return item.utilisateur_id;
  const full = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
  return full || u.username || item.utilisateur_id;
}

function getContact(item: SubscriptionAdminItem): string {
  const u = item.utilisateur as (SubscriptionAdminItem['utilisateur'] & ContactFields) | null;
  return u?.telephone || u?.phone || '—';
}

/** Événement déclencheur : l'abonnement du client est tombé à 0 %. */
const estAZero = (a: SubscriptionAdminItem) => (a.pourcentage_restant ?? 0) <= 0;

export const ActivationPage: React.FC = () => {
  const [abonnements, setAbonnements] = useState<SubscriptionAdminItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const charger = useCallback(async (silencieux = false) => {
    if (!silencieux) setLoading(true);
    setErrorMessage(null);
    try {
      setAbonnements(await subscriptionsService.getAbonnements());
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossible de charger la liste des clients.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
    // Surveillance : un client dont l'abonnement atteint 0 % apparaît automatiquement.
    const timer = window.setInterval(() => void charger(true), 30000);
    return () => window.clearInterval(timer);
  }, [charger]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const aActiver = useMemo(() => abonnements.filter(estAZero), [abonnements]);

  const activer = async (abo: SubscriptionAdminItem) => {
    setActivatingId(abo.id);
    setErrorMessage(null);
    try {
      await subscriptionsService.reactiverAbonnement(abo.id); // remet l'abonnement à 100 %
      setToastMessage(`Compte de ${getNomClient(abo)} activé : abonnement réinitialisé à 100%.`);
      await charger(true);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "L'activation a échoué.");
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <WorkspaceLayout active="dashboard" tag="· Section ACTIVATION">
      {toastMessage && (
        <div role="status" aria-live="polite" className="toast">
          <CheckCircle2 size={14} style={{ verticalAlign: '-2px', marginRight: 8 }} aria-hidden="true" />
          {toastMessage}
        </div>
      )}

      <header className="page-heading">
        <div>
          <h1>Activation des comptes clients</h1>
          <p className="sub">
            Clients (Responsable entreprise, Ministère) dont l'abonnement est tombé à 0%.
          </p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => void charger()}
          disabled={loading || activatingId !== null}
        >
          <RefreshCw size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      {errorMessage && <div role="alert" className="section-error">{errorMessage}</div>}

      <section className="import-summary" aria-label="Résumé">
        <article className="card">
          <span>Clients à activer</span>
          <strong className={aActiver.length > 0 ? 'metric-red' : 'metric-green'}>{aActiver.length}</strong>
        </article>
      </section>

      <section className="card table-card" aria-label="Clients à activer">
        {aActiver.length === 0 ? (
          <div className="empty-state">
            <UserCheck size={34} aria-hidden="true" />
            <strong>{loading ? 'Chargement…' : 'Aucun client en attente d’activation'}</strong>
            {!loading && <span>Les clients apparaîtront ici dès que leur abonnement atteindra 0%.</span>}
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nom du client</th>
                  <th>Mail</th>
                  <th>Contact</th>
                  <th>Abonnement</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {aActiver.map((abo) => (
                  <tr key={abo.id}>
                    <td className="strong-cell">{getNomClient(abo)}</td>
                    <td>{abo.utilisateur?.email ?? '—'}</td>
                    <td>{getContact(abo)}</td>
                    <td style={{ minWidth: 150 }}>
                      <SubscriptionProgressGauge percentage={0} size="sm" />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn ok sm"
                        onClick={() => void activer(abo)}
                        disabled={activatingId !== null}
                      >
                        <Sparkles size={13} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
                        {activatingId === abo.id ? 'Activation…' : 'ACTIVER'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </WorkspaceLayout>
  );
};

export default ActivationPage;
