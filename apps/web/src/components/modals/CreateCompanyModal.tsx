import { useState } from "react";
import Modal from "../ui/Modal";
export default function CreateCompanyModal({ nextName, onCreate, onClose }: { nextName: string; onCreate: (n: string) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <Modal title="Créer une entreprise" onClose={onClose}>
      <label className="field">NOM AFFICHÉ<input placeholder={nextName} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <button className="btn primary" style={{ width: "100%", marginTop: 14 }} onClick={() => onCreate(name || nextName)}>Créer</button>
    </Modal>
  );
}
