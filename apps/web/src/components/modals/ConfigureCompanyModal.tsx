import { useState } from "react";
import Modal from "../ui/Modal";
import Toggle from "../ui/Toggle";

const ROWS: [string, boolean, boolean?][] = [
  ["Collecte terrain COOKTRACE", true], ["Cartographie COOKTRACE", true], ["Reporting COOKTRACE", true],
  ["Collecte terrain TRACE ÉNERGIE", false], ["Cartographie TRACE ÉNERGIE", false], ["Reporting TRACE ÉNERGIE", false],
  ["Export de données", true], ["Administration des utilisateurs par le responsable", true],
];
export default function ConfigureCompanyModal({ name, onClose }: { name: string; onClose: () => void }) {
  const [cook, setCook] = useState(true);
  const [trace, setTrace] = useState(false);
  const [opts, setOpts] = useState(ROWS.map((r) => r[1]));
  return (
    <Modal title={`${name} — Configuration des activités`} onClose={onClose}>
      <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>MODULES MÉTIER</div>
      <div className="row" style={{ justifyContent: "space-between", padding: "10px 0", fontWeight: 700 }}>PHAOS COOKTRACE <Toggle on={cook} onChange={setCook} /></div>
      <div className="row" style={{ justifyContent: "space-between", padding: "10px 0", fontWeight: 700 }}>TRACE ÉNERGIE <Toggle on={trace} onChange={setTrace} /></div>
      <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700, margin: "12px 0 4px" }}>OPTIONS</div>
      {ROWS.map(([label], i) => (
        <div key={label} className="row" style={{ justifyContent: "space-between", padding: "8px 0" }}>{label}
          <Toggle on={opts[i]} onChange={(v) => setOpts(opts.map((o, j) => (j === i ? v : o)))} /></div>
      ))}
    </Modal>
  );
}
