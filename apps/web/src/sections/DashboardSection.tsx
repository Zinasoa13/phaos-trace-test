import { useState } from "react";
import PageHeader from "../components/ui/PageHeader";
import KpiCard from "../components/ui/KpiCard";
import Select from "../components/ui/Select";
import Callout from "../components/ui/Callout";
import MonthlyLineChart from "../components/charts/MonthlyLineChart";
import Funnel from "../components/charts/Funnel";
import CompanyBarChart from "../components/charts/CompanyBarChart";
import { perfRows } from "../data/mock";

const KPIS: [string, string, ("orange" | "blue" | "green" | "red")?, string?][] = [
  ["Entreprises suivies", "6", "orange"], ["Modèles de foyers", "13"], ["QR générés", "1 877"], ["QR imprimés", "1 877"], ["QR attribués", "1 877"], ["QR associés à des Fatana", "1 617"],
  ["Stocks", "587"], ["Distributions déclarées", "978"], ["Réceptions confirmées", "913", "blue"], ["Vérifiées", "702", "green"], ["Validées", "621", "green"], ["Ménages bénéficiaires", "978"],
  ["Régions couvertes", "16"], ["Points de vente actifs", "22"], ["Anomalies ouvertes", "16", "red"], ["Vérifications effectuées", "754"], ["Progression objectifs", "24.0 %", "orange", "621 / 2 592 (fictif)"], ["Recettes déclarées", "26 M Ar"],
];

export default function DashboardSection() {
  const [f, setF] = useState({ e: "Toutes les entreprises", r: "Toutes", m: "Toutes", p: "6 derniers mois" });
  return (
    <>
      <PageHeader title="Centre de pilotage PHAOS" subtitle="Supervision consolidée des six entreprises accompagnées (anonymisées, données fictives)." />
      <div className="card grid g4" style={{ background: "var(--soft)", marginBottom: 14 }}>
        <Select label="Entreprise" value={f.e} onChange={(e) => setF({ ...f, e })} options={["Toutes les entreprises", ...Array.from({ length: 6 }, (_, i) => `Entreprise ${i + 1}`)]} />
        <Select label="Région" value={f.r} onChange={(r) => setF({ ...f, r })} options={["Toutes", "Analamanga", "Vakinankaratra", "Itasy"]} />
        <Select label="Modèle" value={f.m} onChange={(m) => setF({ ...f, m })} options={["Toutes", "FA01", "FA02", "FA03"]} />
        <Select label="Période" value={f.p} onChange={(p) => setF({ ...f, p })} options={["6 derniers mois", "3 derniers mois", "12 derniers mois"]} />
      </div>
      <div className="grid g6">{KPIS.map(([l, v, t, n]) => <KpiCard key={l} label={l} value={v} tone={t} note={n} />)}</div>
      <div className="grid g2" style={{ margin: "16px 0" }}>
        <div className="card"><h2>Évolution mensuelle</h2><MonthlyLineChart series={[{ key: "ventes", color: "#f26a10" }, { key: "verifiees", color: "#1272c8" }, { key: "validees", color: "#1f9a4e" }]} /></div>
        <div className="card"><h2>Entonnoir consolidé</h2><Funnel /></div>
      </div>
      <div className="card"><h2>Production, étiquetage et ventes par entreprise</h2><CompanyBarChart /></div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Comparaison des performances</h2>
        <Callout>Pas de classement : les objectifs et périmètres géographiques diffèrent. Les écarts sont des données fictives et non des performances réelles.</Callout>
        <table>
          <thead><tr>{["Entreprise", "Phase", "Étiquetés", "Ventes", "Validées", "Taux validation", "Avancement objectif", "Régions", "Qualité données", "Délai moyen validation"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{perfRows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} style={i === 0 ? { fontWeight: 700 } : undefined}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </>
  );
}
