import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import PageHeader from '../../components/ui/PageHeader';
import UnifiedReportPanel from '../../components/reports/UnifiedReportPanel';
import { useAuthStore } from '../../store/auth.store';

export default function UnifiedReportsPage() {
  const role = useAuthStore((state) => state.role);
  const normalise = (role ?? '').toUpperCase();
  const basePath =
    normalise === 'MINISTERE'
      ? '/institution'
      : normalise === 'RESPONSABLE_ENTREPRISE'
        ? '/company'
        : '/admin';

  return (
    <WorkspaceLayout
      basePath={basePath}
      active="rapports"
      tag="· PHAOS TRACE — Rapports & Résultats"
    >
      <PageHeader
        title="Rapports & Résultats"
        subtitle="Rapports filtrables, imprimables (PDF) et exportables en CSV / Excel. Choisissez le modèle Entreprise (ventes) ou Ministère (distributions)."
      />
      <UnifiedReportPanel />
    </WorkspaceLayout>
  );
}
