import PageHeader from "../components/ui/PageHeader";
import UnifiedReportPanel from "../components/reports/UnifiedReportPanel";

export default function RapportsSection() {
  return (
    <>
      <PageHeader
        title="Rapports & Résultats"
        subtitle="Rapports filtrables, imprimables (PDF) et exportables en CSV / Excel."
      />
      <UnifiedReportPanel />
    </>
  );
}
