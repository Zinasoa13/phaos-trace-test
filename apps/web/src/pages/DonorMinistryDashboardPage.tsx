import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Eye,
  Globe2,
  Lock,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import { authenticatedFetch, readApiError } from '../services/api-client';
import { useAuthStore } from '../store/auth.store';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

interface DistributionRecord {
  id: string;
  canal?: 'gratuit' | 'subventionne';
  region?: string | null;
  commune?: string | null;
  nom_projet?: string | null;
  id_menage?: string | null;
  nom_menage?: string | null;
  date_distribution?: string | null;
  produit?: {
    id: string;
    modele?: string;
    statut_conformite?: string;
  } | null;
}

interface OrganizationRecord {
  id: string;
  name: string;
  type: string;
  projet_ids?: string[];
  regions?: string[];
}

/**
 * Tâche 1.6 — Tableau de bord analytique macro en lecture seule
 * dédié au rôle MINISTERE (Ministère).
 * Aucune action de modification opérationnelle n'est exposée.
 */
export const DonorMinistryDashboardPage: React.FC = () => {
  const organizationId = useAuthStore((s) => s.user?.organisation?.id);
  const subscriptionExpired = useAuthStore((s) => s.subscriptionExpired);
  const subscriptionExpiredInfo = useAuthStore((s) => s.subscriptionExpiredInfo);

  const [distributions, setDistributions] = useState<DistributionRecord[]>([]);
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const titreEspace = 'Tableau de bord Ministère — Suivi National';

  const monOrganisation = useMemo(
    () =>
      organizationId
        ? organizations.find((o) => o.id === organizationId)
        : undefined,
    [organizations, organizationId],
  );

  const chargerDonneesMacro = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [distRes, orgRes] = await Promise.all([
        authenticatedFetch(`${API_BASE}/api/v1/distributions`, { method: 'GET' }),
        authenticatedFetch(`${API_BASE}/api/v1/organizations`, { method: 'GET' }),
      ]);

      if (!distRes.ok) throw await readApiError(distRes);
      if (!orgRes.ok) throw await readApiError(orgRes);

      const distBody = await distRes.json();
      const orgBody = await orgRes.json();

      setDistributions(
        Array.isArray(distBody)
          ? distBody
          : Array.isArray(distBody?.data)
            ? distBody.data
            : [],
      );
      setOrganizations(
        Array.isArray(orgBody)
          ? orgBody
          : Array.isArray(orgBody?.data)
            ? orgBody.data
            : [],
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les indicateurs analytiques.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!subscriptionExpired) {
      void chargerDonneesMacro();
    }
  }, [subscriptionExpired, chargerDonneesMacro]);

  const indicateurs = useMemo(() => {
    const totalDeployes = distributions.length;
    const gratuits = distributions.filter((d) => d.canal === 'gratuit').length;
    const subventionnes = distributions.filter((d) => d.canal === 'subventionne').length;

    const menagesUniques = new Set(
      distributions
        .map((d) => d.id_menage || d.nom_menage)
        .filter((v): v is string => Boolean(v && v.trim())),
    ).size;

    const regionsCouvertesSet = new Set(
      distributions
        .map((d) => d.region?.trim())
        .filter((r): r is string => Boolean(r)),
    );
    // Référence nationale : 23 régions à Madagascar
    const tauxCouverture = Math.min(
      100,
      Math.round((regionsCouvertesSet.size / 23) * 100 * 10) / 10,
    );

    const conformes = distributions.filter(
      (d) =>
        d.produit?.statut_conformite === 'conforme' ||
        d.produit?.statut_conformite === 'valide',
    ).length;
    const tauxTracabilite =
      totalDeployes > 0
        ? Math.round((conformes / totalDeployes) * 100 * 10) / 10
        : 100;

    return {
      totalDeployes,
      gratuits,
      subventionnes,
      menagesUniques,
      regionsCouvertes: regionsCouvertesSet.size,
      tauxCouverture,
      tauxTracabilite,
    };
  }, [distributions]);

  const donneesParRegion = useMemo(() => {
    const map = new Map<string, { region: string; volume: number; gratuits: number; subventionnes: number }>();
    for (const d of distributions) {
      const reg = d.region?.trim() || 'Non renseignée';
      const entry = map.get(reg) ?? {
        region: reg,
        volume: 0,
        gratuits: 0,
        subventionnes: 0,
      };
      entry.volume += 1;
      if (d.canal === 'gratuit') entry.gratuits += 1;
      if (d.canal === 'subventionne') entry.subventionnes += 1;
      map.set(reg, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.volume - a.volume);
  }, [distributions]);

  return (
    <WorkspaceLayout
      basePath="/institution"
      active="dashboard"
      tag="· Vision Institutionnelle (Lecture seule)"
    >
      <div className="min-h-screen space-y-6 bg-slate-50 p-6 text-slate-900">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              <Eye className="h-3.5 w-3.5" />
              Consultation analytique en lecture seule
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{titreEspace}</h1>
            <p className="text-sm text-slate-600">
              Indicateurs agrégés de traçabilité, volume d'équipements déployés et couverture territoriale.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void chargerDonneesMacro()}
            disabled={loading || subscriptionExpired}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Actualisation...' : 'Actualiser'}
          </button>
        </header>

        {subscriptionExpired ? (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 p-6 text-red-900 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <Lock className="h-6 w-6 text-red-600" />
              <div>
                <h2 className="text-base font-bold">
                  Accès au tableau de bord suspendu
                </h2>
                <p className="text-sm text-red-800">
                  {subscriptionExpiredInfo?.message ??
                    "Votre abonnement d'un mois est expiré. Contactez le Superadmin pour le réactiver."}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            {monOrganisation && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Périmètre du compte — {monOrganisation.name}
                    </h2>
                    <p className="text-sm text-slate-600">
                      Projets rattachés et union automatique des régions couvertes.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Projets
                    </div>
                    <div className="text-xl font-bold text-slate-900">
                      {monOrganisation.projet_ids?.length ?? 0}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Régions
                    </div>
                    <div className="text-xl font-bold text-slate-900">
                      {monOrganisation.regions?.length ?? 0}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(monOrganisation.regions ?? []).length === 0 ? (
                    <span className="text-sm text-slate-500">
                      Aucune région rattachée : sélectionnez au moins un projet.
                    </span>
                  ) : (
                    (monOrganisation.regions ?? []).map((region) => (
                      <span
                        key={region}
                        className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                      >
                        {region}
                      </span>
                    ))
                  )}
                </div>
              </section>
            )}

            {/* KPI macro agrégés */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <span>Équipements déployés</span>
                  <PackageCheck className="h-4 w-4 text-orange-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">
                  {indicateurs.totalDeployes}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Gratuit : {indicateurs.gratuits} · Subv. : {indicateurs.subventionnes}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  <span>Couverture territoriale</span>
                  <Globe2 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-emerald-900">
                  {indicateurs.tauxCouverture}%
                </div>
                <div className="mt-1 text-xs text-emerald-700">
                  {indicateurs.regionsCouvertes} / 23 régions couvertes
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <span>Indice de traçabilité</span>
                  <ShieldCheck className="h-4 w-4 text-blue-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">
                  {indicateurs.tauxTracabilite}%
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Équipements certifiés conformes
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <span>Ménages bénéficiaires</span>
                  <Users className="h-4 w-4 text-indigo-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-slate-900">
                  {indicateurs.menagesUniques}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {organizations.length} organisation(s) rattachée(s)
                </div>
              </div>
            </section>

            {/* Graphique de répartition régionale */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Activity className="h-4 w-4 text-orange-600" />
                  Volume déployé par région (agrégé)
                </h2>
              </div>

              {donneesParRegion.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Aucune distribution enregistrée pour le moment.
                </div>
              ) : (
                <div style={{ width: '100%', height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={donneesParRegion}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="region" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="gratuits" name="Canal gratuit" fill="#10b981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="subventionnes" name="Canal subventionné" fill="#f97316" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Synthèse tabulaire en lecture seule */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 px-5 py-3.5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                  Répartition territoriale détaillée (lecture seule)
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-600">
                      <th className="px-4 py-3 font-semibold">Région</th>
                      <th className="px-4 py-3 font-semibold">Volume total</th>
                      <th className="px-4 py-3 font-semibold">Canal gratuit</th>
                      <th className="px-4 py-3 font-semibold">Canal subventionné</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {donneesParRegion.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                          Aucune donnée régionale disponible.
                        </td>
                      </tr>
                    ) : (
                      donneesParRegion.map((row) => (
                        <tr key={row.region}>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {row.region}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-900">
                            {row.volume}
                          </td>
                          <td className="px-4 py-3 text-emerald-700">{row.gratuits}</td>
                          <td className="px-4 py-3 text-orange-700">
                            {row.subventionnes}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </WorkspaceLayout>
  );
};

export default DonorMinistryDashboardPage;
