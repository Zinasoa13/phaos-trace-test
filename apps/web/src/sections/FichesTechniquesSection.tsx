import PageHeader from "../components/ui/PageHeader";
import FichesFoyersView from "../components/products/FichesFoyersView";

export default function FichesTechniquesSection() {
  return (
    <>
      <PageHeader
        title="Fiches techniques des foyers"
        subtitle="Caractéristiques des foyers enregistrés en base, par lot : identification, performances, construction, conformité et stock."
      />
      <FichesFoyersView afficherEntreprise />
    </>
  );
}
