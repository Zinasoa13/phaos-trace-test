import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import UnifiedReportPanel from '../../components/reports/UnifiedReportPanel';

export default function EnterpriseDashboardPage() {
  return (
    <WorkspaceLayout
      basePath="/company"
      active="dashboard"
      tag="· PHAOS TRACE — Espace Entreprise"
    >
      <header className="page-heading">
        <div>
          <h1>Tableau de bord Entreprise</h1>
          <p className="sub">
            Ventes, écoulement revendeurs et ménages validés de votre organisation.
          </p>
        </div>
      </header>
      <UnifiedReportPanel initialType="ENTREPRISE" />
    </WorkspaceLayout>
  );
}
