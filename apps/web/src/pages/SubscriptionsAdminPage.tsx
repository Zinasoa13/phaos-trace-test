import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import Modal from '../components/ui/Modal';
import { SubscriptionProgressGauge } from '../components/subscription/SubscriptionProgressGauge';
import {
  subscriptionsService,
  type StatutAbonnement,
  type SubscriptionAdminItem,
} from '../services/subscriptions.service';

const ROLE_LABELS: Record<string, string> = {
  RESPONSABLE_ENTREPRISE: 'Responsable entreprise',
  MINISTERE: 'Ministère',
};

function formaterDate(dateIso?: string | null): string {
  if (!dateIso) return '—';
  const parsed = new Date(dateIso);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function getNomClient(item: SubscriptionAdminItem): string {
  const u = item.utilisateur;
  if (!u) return item.utilisateur_id;
  const full = `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim();
  return full || u.username || item.utilisateur_id;
}

function badgeStatut(statut: StatutAbonnement) {
  switch (statut) {
    case 'actif':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Actif
        </span>
      );
    case 'expire':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
          <XCircle className="h-3.5 w-3.5" />
          Expiré
        </span>
      );
    case 'suspendu':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
          <ShieldAlert className="h-3.5 w-3.5" />
          Suspendu
        </span>
      );
  }
}

export const SubscriptionsAdminPage: React.FC = () => {
  const [abonnements, setAbonnements] = useState<SubscriptionAdminItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statutFiltre, setStatutFiltre] = useState<StatutAbonnement | 'tous'>('tous');
  const [recherche, setRecherche] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modale de confirmation de réactivation
  const [cibleConfirmation, setCibleConfirmation] =
    useState<SubscriptionAdminItem | null>(null);
  const [isReactivating, setIsReactivating] = useState<boolean>(false);

  // Toast de confirmation visuelle
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const chargerAbonnements = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const liste = await subscriptionsService.getAbonnements();
      setAbonnements(liste);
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
    void chargerAbonnements();
  }, [chargerAbonnements]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleConfirmerActivation = async () => {
    if (!cibleConfirmation) return;
    setIsReactivating(true);
    setErrorMessage(null);
    try {
      const reactive = await subscriptionsService.reactiverAbonnement(
        cibleConfirmation.id,
      );
      const nomClient = getNomClient(reactive);
      setCibleConfirmation(null);
      setToastMessage(
        `Abonnement de ${nomClient} activé à 100% jusqu'au ${formaterDate(reactive.date_expiration)} (30 jours).`,
      );
      await chargerAbonnements();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "La réactivation de l'abonnement a échoué.",
      );
    } finally {
      setIsReactivating(false);
    }
  };

  const abonnementsFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return abonnements.filter((item) => {
      if (statutFiltre !== 'tous' && item.statut !== statutFiltre) {
        return false;
      }
      if (!q) return true;

      const u = item.utilisateur;
      const champs = [
        u?.firstName,
        u?.lastName,
        u?.username,
        u?.email,
        u?.role,
        u?.organization?.name,
        u?.dolibarrTiersId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return champs.includes(q);
    });
  }, [abonnements, statutFiltre, recherche]);

  const stats = useMemo(() => {
    const total = abonnements.length;
    const actifs = abonnements.filter((a) => a.statut === 'actif').length;
    const inactifs = abonnements.filter((a) => a.statut !== 'actif').length;
    const moyennePct =
      total > 0
        ? Math.round(
            (abonnements.reduce((acc, a) => acc + (a.pourcentage_restant ?? 0), 0) /
              total) *
              10,
          ) / 10
        : 0;
    return { total, actifs, inactifs, moyennePct };
  }, [abonnements]);

  return (
    <WorkspaceLayout active="dashboard" tag="· Section ABONNEMENT">
      <div className="min-h-screen space-y-6 bg-slate-50 p-6 text-slate-900">
        {/* Toast flottant de succès */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed right-6 top-6 z-50 flex max-w-md items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-600 px-4 py-3 text-sm font-medium text-white shadow-xl"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="flex-1">{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Fermer la notification"
              className="rounded p-0.5 text-emerald-100 hover:bg-emerald-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-orange-600 p-2.5 text-white shadow-xs">
              <CreditCard className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                ABONNEMENT — Gestion des accès clients
              </h1>
              <p className="text-sm text-slate-600">
                Supervision du cycle mensuel (30 jours) pour les comptes Responsable entreprise et Ministère.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void chargerAbonnements()}
            disabled={loading || isReactivating}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Actualisation...' : 'Actualiser'}
          </button>
        </header>

        {/* Cartes KPI */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total clients abonnés
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Abonnements actifs
            </div>
            <div className="mt-1 text-2xl font-bold text-emerald-800">{stats.actifs}</div>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 shadow-2xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-red-700">
              Expirés / Inactifs
            </div>
            <div className="mt-1 text-2xl font-bold text-red-800">{stats.inactifs}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Validité moyenne restante
            </div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{stats.moyennePct}%</div>
          </div>
        </section>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMessage}
          </div>
        )}

        {/* Tableau récapitulatif */}
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'tous', label: 'Tous' },
                  { id: 'actif', label: 'Actifs' },
                  { id: 'expire', label: 'Expirés' },
                  { id: 'suspendu', label: 'Suspendus' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatutFiltre(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statutFiltre === tab.id
                      ? 'bg-orange-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher client, rôle, organisation..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          {loading && abonnements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Chargement des abonnements clients...
            </div>
          ) : abonnementsFiltres.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Aucun abonnement ne correspond aux critères sélectionnés.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3 font-semibold">Client</th>
                    <th className="px-4 py-3 font-semibold">Rôle</th>
                    <th className="px-4 py-3 font-semibold">Organisation / Tiers Dolibarr</th>
                    <th className="px-4 py-3 font-semibold">Date d'échéance</th>
                    <th className="w-60 px-4 py-3 font-semibold">% Restant (1 mois)</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                    <th className="px-4 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {abonnementsFiltres.map((abo) => {
                    const user = abo.utilisateur;
                    const nomClient = getNomClient(abo);
                    const roleLibelle = user?.role
                      ? ROLE_LABELS[user.role.toUpperCase()] ?? user.role
                      : '—';
                    const estInactif = abo.statut !== 'actif';

                    return (
                      <tr key={abo.id} className="transition hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900">{nomClient}</div>
                          <div className="text-xs text-slate-500">
                            {user ? `@${user.username} · ${user.email}` : abo.utilisateur_id}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <span className="inline-block rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">
                            {roleLibelle}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-slate-700">
                          <div className="font-medium text-slate-900">
                            {user?.organization?.name ?? 'Organisation non renseignée'}
                          </div>
                          {user?.dolibarrTiersId && (
                            <div className="text-slate-500">
                              Tiers Dolibarr #{user.dolibarrTiersId}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <div className="font-semibold text-slate-900">
                            {formaterDate(abo.date_expiration)}
                          </div>
                          <div className="mt-0.5 inline-flex items-center gap-1 text-slate-500">
                            <Clock className="h-3 w-3" />
                            {abo.statut === 'actif'
                              ? `${abo.jours_restants} jour(s) restant(s)`
                              : 'Échéance atteinte'}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <SubscriptionProgressGauge
                            percentage={abo.pourcentage_restant}
                          />
                        </td>

                        <td className="px-4 py-3.5">{badgeStatut(abo.statut)}</td>

                        <td className="px-4 py-3.5 text-right">
                          {estInactif ? (
                            <button
                              type="button"
                              onClick={() => setCibleConfirmation(abo)}
                              disabled={isReactivating}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              Activer
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">
                              Cycle en cours
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Modale de confirmation d'activation */}
        {cibleConfirmation && (
          <Modal
            title="Confirmer l'activation de l'abonnement"
            onClose={() => {
              if (!isReactivating) setCibleConfirmation(null);
            }}
          >
            <div className="space-y-4 text-sm text-slate-700">
              <p>
                Vous êtes sur le point de réactiver l'abonnement de{' '}
                <strong>{getNomClient(cibleConfirmation)}</strong> (
                {cibleConfirmation.utilisateur?.email ?? cibleConfirmation.utilisateur_id}).
              </p>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <ul className="list-disc space-y-1 pl-4">
                  <li>Le statut passera immédiatement à <strong>Actif</strong></li>
                  <li>Le compteur sera réinitialisé à <strong>100%</strong> pour <strong>30 jours</strong></li>
                  <li>Le blocage éventuel de l'interface client sera immédiatement levé</li>
                </ul>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCibleConfirmation(null)}
                  disabled={isReactivating}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmerActivation()}
                  disabled={isReactivating}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isReactivating ? 'Activation en cours...' : 'Confirmer et Activer'}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </WorkspaceLayout>
  );
};

export default SubscriptionsAdminPage;
