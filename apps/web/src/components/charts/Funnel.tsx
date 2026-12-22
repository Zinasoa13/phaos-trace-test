import { funnel } from "../../data/mock";
export default function Funnel() {
  const max = funnel[0].value;
  return (
    <div>
      {funnel.map((f) => (
        <div key={f.label}>
          <div className="row" style={{ justifyContent: "space-between", fontSize: 11 }}><span>{f.label}</span><b>{f.value.toLocaleString("fr-FR")}</b></div>
          <div className="bar"><div style={{ width: `${(f.value / max) * 100}%`, background: f.color }} /></div>
        </div>
      ))}
    </div>
  );
}
