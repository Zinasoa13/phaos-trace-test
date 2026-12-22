import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import UnifiedReportPanel from '../../components/reports/UnifiedReportPanel';

export default function EntrepriseRapportsPage() {
  return (
    <WorkspaceLayout basePath="/company" active="rapports" tag="· PHAOS TRACE — Rapport Entreprise">
      <header className="page-heading">
        <div>
          <h1>Rapport Entreprise</h1>
          <p className="sub">Rapport filtrable, imprimable (PDF) et exportable en CSV / Excel : ventes, ménages clients, revendeurs, SAV et résultats par région.</p>
        </div>
      </header>
      <UnifiedReportPanel initialType="ENTREPRISE" />
    </WorkspaceLayout>
  );
}
