import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import FichesFoyersView from '../../components/products/FichesFoyersView';

export default function EntrepriseFichesTechniquesPage() {
  return (
    <WorkspaceLayout basePath="/company" tag="· PHAOS TRACE — Fiches techniques">
      <header className="page-heading">
        <div>
          <h1>Fiches techniques</h1>
          <p className="sub">Caractéristiques des foyers de votre entreprise, par lot : performances, construction, conformité et stock.</p>
        </div>
      </header>
      <FichesFoyersView />
    </WorkspaceLayout>
  );
}
