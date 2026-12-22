import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Camera, Printer } from "lucide-react";
import PageHeader from "../components/ui/PageHeader";
import Callout from "../components/ui/Callout";
import Badge from "../components/ui/Badge";
import Select from "../components/ui/Select";
import { qrcodesApi, type QrActivationItem } from "../services/qrcodes.api";

export default function QrManagementSection() {
  const [ent, setEnt] = useState("Entreprise 1");
  const [qty, setQty] = useState(20);
  const [codes, setCodes] = useState<string[]>(() => Array.from({ length: 20 }, (_, i) => `PCT-ENT01-FA00-${String(580 + i).padStart(6, "0")}`));
  const [log, setLog] = useState<string[]>([]);
  const [manual, setManual] = useState("");
  const [qrCodes, setQrCodes] = useState<QrActivationItem[]>([]);

  useEffect(() => {
    let actif = true;
    qrcodesApi.listerPourActivation()
      .then((items) => { if (actif) setQrCodes(items); })
      .catch(() => { if (actif) setQrCodes([]); });
    return () => { actif = false; };
  }, []);

  const generate = () => {
    const n = ent.slice(-1).padStart(2, "0");
    setCodes(Array.from({ length: qty }, (_, i) => `PCT-ENT${n}-FA00-${String(600 + i).padStart(6, "0")}`));
    setLog([`${new Date().toISOString().slice(0, 16).replace("T", " ")} PHAOS · Génération de ${qty} codes QR attribués à ENT${n}`, ...log]);
  };

  return (
    <>
      <PageHeader title="PHAOS QR Management" subtitle="Génération → impression → attribution → remise → association au Fatana → vérification" />
      <div className="grid" style={{ gridTemplateColumns: "1fr 2fr" }}>
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card grid">
            <h2>1. Générer un lot</h2>
            <Select label="Entreprise attributaire" value={ent} onChange={setEnt} options={Array.from({ length: 6 }, (_, i) => `Entreprise ${i + 1}`)} />
            <Select label="Modèle (si connu)" options={["Modèle inconnu (FA00 générique)", "FA01", "FA02", "FA03"]} />
            <label className="field">Quantité (1 à 5 000)<input type="number" min={1} max={5000} value={qty} onChange={(e) => setQty(+e.target.value)} /></label>
            <button className="btn primary" onClick={generate}>Générer les identifiants</button>
            <small style={{ color: "var(--muted)" }}>Convention : PCT-ENT01-FA01-000001. L'identifiant imprimé ne change jamais ; un code générique est associé au modèle lors de l'étiquetage.</small>
          </div>
          <div className="card grid">
            <h2>Vérifier un code QR</h2>
            <button className="btn primary" style={{ padding: 28, fontSize: 14 }}><Camera size={16} /> Scanner le QR du Fatana</button>
            <div className="row"><input className="mono" style={{ flex: 1, padding: 8 }} placeholder="PCT-…" value={manual} onChange={(e) => setManual(e.target.value)} /><button className="btn dark">Vérifier</button></div>
          </div>
        </div>
        <div className="card">
          <h2>Historique des lots</h2>
          <table>
            <thead><tr><th>Lot</th><th>Entreprise</th><th>Qté</th><th>Créé</th><th>Étapes</th><th /></tr></thead>
            <tbody>{qrCodes.map((qr, i) => (
              <tr key={qr.id} className={i === 0 ? "sel" : ""}>
                <td className="mono"><b>{qr.code}</b></td><td>{qr.reference_lot || '—'}</td><td>{qr.numero_serie || '—'}</td><td>{qr.date_generation ? new Date(qr.date_generation).toLocaleDateString('fr-FR') : '—'}</td>
                <td className="row"><Badge tone={qr.statut === 'active' ? "green" : "grey"}>{qr.statut === 'active' ? 'Activé' : 'Non attribué'}</Badge></td>
                <td><button className="link" style={{ color: "var(--orange)" }}>Ouvrir</button></td>
              </tr>))}
              {qrCodes.length === 0 && <tr><td colSpan={6} className="empty-cell">Aucun QR code trouvé.</td></tr>}</tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Lot LOT-ENT01-014 — {codes.length} codes</h2>
          <div className="row no-print"><Select label="" options={["Moyenne (45 mm)", "Petite (30 mm)", "Grande (60 mm)"]} />
            <button className="btn dark" onClick={() => window.print()}><Printer size={12} /> Imprimer / PDF</button><button className="btn">Remettre à l'entreprise</button></div>
        </div>
        <Callout>Planche A4 imprimable (marges de découpe incluses). Utilisez « Enregistrer en PDF » dans la boîte d'impression pour télécharger la planche. Chaque QR contient uniquement une URL contrôlée vers l'identifiant.</Callout>
        <div className="grid g4" style={{ marginTop: 14, width: "fit-content" }}>
          {codes.map((c) => (
            <div key={c} className="qr-cell"><QRCodeSVG value={`https://cooktrace.demo/q/${c}`} size={110} /><div className="mono" style={{ fontSize: 7 }}>{c}</div><div style={{ color: "var(--muted)" }}>PHAOS COOKTRACE</div></div>
          ))}
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}><h2>Journal des opérations QR</h2>{log.length ? log.map((l) => <div key={l} className="mono">{l}</div>) : <div className="mono">Aucune opération QR.</div>}</div>
    </>
  );
}
