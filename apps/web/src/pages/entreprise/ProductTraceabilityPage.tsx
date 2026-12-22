import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import RechercheProduitDebounce from '../../components/products/RechercheProduitDebounce';

export default function ProductTraceabilityPage() {
  return (
    <WorkspaceLayout basePath="/company" active="fiches" tag="· PHAOS TRACE — Traçabilité Produit">
      <header className="page-heading">
        <div>
          <h1>Produit & Traçabilité</h1>
          <p className="sub">Recherchez un produit par numéro de série pour ouvrir sa fiche et sa chronologie.</p>
        </div>
      </header>
      <section className="card product-search-card">
        <h2>Recherche par numéro de série</h2>
        <RechercheProduitDebounce />
      </section>
    </WorkspaceLayout>
  );
}
