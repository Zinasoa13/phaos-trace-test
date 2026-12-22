export const companies = [
  { id: 1, name: "Entreprise 1", phase: "Très active", regions: "Analamanga, Vakinankaratra, Itasy", nif: "NIF-DEMO-4000", tagged: 519, sales: 394, validated: 246, models: "FA01, FA02, FA03", pv: 6, agents: 12 },
  { id: 2, name: "Entreprise 2", phase: "Active", regions: "Atsinanana, Alaotra-Mangoro, Analanjirofo", nif: "NIF-DEMO-4017", tagged: 378, sales: 252, validated: 173, models: "FA01, FA02, FA03", pv: 6, agents: 12 },
  { id: 3, name: "Entreprise 3", phase: "Active", regions: "Haute Matsiatra, Amoron'i Mania, Ihorombe", nif: "NIF-DEMO-4034", tagged: 280, sales: 158, validated: 98, models: "FA01, FA02", pv: 3, agents: 3 },
  { id: 4, name: "Entreprise 4", phase: "En progression", regions: "Boeny, Sofia, Betsiboka", nif: "NIF-DEMO-4051", tagged: 220, sales: 104, validated: 74, models: "FA01, FA02", pv: 3, agents: 3 },
  { id: 5, name: "Entreprise 5", phase: "Retards de distribution", regions: "Menabe, Atsimo-Andrefana", nif: "NIF-DEMO-4068", tagged: 150, sales: 58, validated: 23, models: "FA01, FA02", pv: 2, agents: 2 },
  { id: 6, name: "Entreprise 6", phase: "Phase de démarrage", regions: "Diana, Sava", nif: "NIF-DEMO-4085", tagged: 70, sales: 12, validated: 7, models: "FA01", pv: 2, agents: 2 },
];

export const monthly = [
  { m: "Mai", ventes: 80, verifiees: 80, validees: 80 },
  { m: "Juin", ventes: 115, verifiees: 115, validees: 115 },
  { m: "Juil.", ventes: 175, verifiees: 172, validees: 168 },
  { m: "Août", ventes: 198, verifiees: 192, validees: 185 },
  { m: "Sept.", ventes: 285, verifiees: 140, validees: 70 },
  { m: "Oct.", ventes: 128, verifiees: 2, validees: 0 },
];

export const funnel = [
  { label: "QR associés", value: 1617, color: "#f26a10" },
  { label: "Déclarées", value: 978, color: "#1272c8" },
  { label: "Réceptionnées", value: 913, color: "#1f9a4e" },
  { label: "Vérifiées", value: 702, color: "#2b2f36" },
  { label: "Validées", value: 621, color: "#e6a84f" },
];

export const byCompany = companies.map((c) => ({ name: c.name, etiquetes: c.tagged, ventes: c.sales, validees: c.validated }));

export const regionsBar = [
  { r: "Analamanga", v: 143 }, { r: "Vakinankaratra", v: 142 }, { r: "Itasy", v: 140 },
  { r: "Atsinanana", v: 87 }, { r: "Alaotra-Mangoro", v: 87 }, { r: "Analanjirofo", v: 87 },
  { r: "Haute Matsiatra", v: 57 }, { r: "Amoron'i Mania", v: 55 },
];

export const reportRows = [
  ["Entreprise 1", 394, 373, 283, 246, "57.9 %"], ["Entreprise 2", 252, 235, 189, 173, "65.5 %"],
  ["Entreprise 3", 158, 150, 110, 98, "58.3 %"], ["Entreprise 4", 104, 95, 80, 74, "67.3 %"],
  ["Entreprise 5", 58, 48, 32, 23, "38.3 %"], ["Entreprise 6", 12, 12, 8, 7, "46.7 %"],
] as const;

export const perfRows = [
  ["Entreprise 1", "Très active", 519, 394, 246, "57.9 %", "29.6 %", 3, "95.1 %", "19 j"],
  ["Entreprise 2", "Active", 378, 252, 173, "65.5 %", "28.5 %", 3, "93.6 %", "19 j"],
  ["Entreprise 3", "Active", 280, 158, 98, "58.3 %", "21.9 %", 3, "95.2 %", "19 j"],
  ["Entreprise 4", "En progression", 220, 104, 74, "67.3 %", "21.0 %", 3, "91.8 %", "19 j"],
  ["Entreprise 5", "Retards de distribution", 150, 58, 23, "38.3 %", "9.6 %", 2, "83.3 %", "19 j"],
  ["Entreprise 6", "Phase de démarrage", 70, 12, 7, "46.7 %", "6.3 %", 2, "100.0 %", "18 j"],
] as const;

export type Status = "Validée" | "Vérifiée" | "Vérification en cours" | "Réception confirmée" | "Rejetée" | "Retournée" | "Distribution déclarée";
export interface Tx { id: string; date: string; fatana: string; type: string; region: string; status: Status; }

const sts: Status[] = ["Validée", "Validée", "Vérification en cours", "Réception confirmée", "Rejetée", "Vérifiée", "Retournée"];
const types = ["Vente", "Vente", "Remise subventionnée", "Distribution"];
const regs = ["Analamanga", "Vakinankaratra", "Itasy"];
export const transactions: Tx[] = Array.from({ length: 120 }, (_, i) => ({
  id: `TX-${String(i + 1).padStart(6, "0")}`,
  date: `2026-0${5 + (i % 5)}-${String(1 + ((i * 7) % 28)).padStart(2, "0")}`,
  fatana: `PCT-ENT01-FA01-${String(i + 1).padStart(6, "0")}`,
  type: types[i % 4], region: regs[i % 3], status: sts[(i * 3) % 7],
}));

export interface Alert { id: number; date: string; ent: string; type: string; obj: string; constat: string; action: string; muted?: boolean; }
const R = "Relancer l'entreprise pour la confirmation de réception.";
const N = "Distribution non confirmée";
const C = "Réception non confirmée après 5 jours";
export const alertsSeed: Alert[] = [
  { id: 1, date: "2026-09-26", ent: "ENT01", type: N, obj: "TX-000062", constat: C, action: R, muted: true },
  { id: 2, date: "2026-10-08", ent: "ENT01", type: N, obj: "TX-000132", constat: C, action: R },
  { id: 3, date: "2026-09-24", ent: "ENT01", type: N, obj: "TX-000168", constat: C, action: R },
  { id: 4, date: "2026-10-01", ent: "ENT01", type: N, obj: "TX-000283", constat: C, action: R },
  { id: 5, date: "2026-10-05", ent: "ENT01", type: N, obj: "TX-000309", constat: C, action: R },
  { id: 6, date: "2026-09-30", ent: "ENT01", type: N, obj: "TX-000345", constat: C, action: R },
  { id: 7, date: "2026-10-13", ent: "ENT01", type: N, obj: "TX-000391", constat: C, action: R },
  { id: 8, date: "2026-09-26", ent: "ENT02", type: N, obj: "TX-000450", constat: C, action: R },
  { id: 9, date: "2026-09-30", ent: "ENT02", type: N, obj: "TX-000498", constat: C, action: R },
  { id: 10, date: "2026-10-03", ent: "ENT02", type: N, obj: "TX-000554", constat: C, action: R },
  { id: 11, date: "2026-10-12", ent: "ENT05", type: "Retard", obj: "Objectif trimestriel", constat: "Retard de distribution par rapport au calendrier fictif", action: "Planifier un point d'étape avec l'entreprise." },
  { id: 12, date: "2026-10-01", ent: "ENT06", type: "Stock faible", obj: "ENT06-PV01", constat: "Stock disponible inférieur au seuil", action: "Prévoir un réapprovisionnement du point de vente.", muted: true },
  { id: 13, date: "2026-10-04", ent: "ENT02", type: "Doublon", obj: "MEN-00041", constat: "Ménage potentiellement dupliqué (même chef de ménage, même fokontany)", action: "Contrôler l'identité du ménage et fusionner ou rejeter." },
  { id: 14, date: "2026-10-04", ent: "ENT03", type: "Justificatif incomplet", obj: "TX-000715", constat: "Justificatif manquant", action: "Demander une correction / pièce complémentaire." },
  { id: 15, date: "2026-09-28", ent: "ENT04", type: "Anomalie de localisation", obj: "TX-000858", constat: "Coordonnées incohérentes avec la région déclarée", action: "Vérification terrain simulée." },
  { id: 16, date: "2026-09-29", ent: "ENT01", type: "QR inconnu", obj: "PCT-ENT09-FA01-000077", constat: "Tentative de scan d'un QR inconnu", action: "Vérifier l'origine de l'étiquette ; signaler un code non émis par PHAOS." },
];

// `qrBatches` retiré : les sections QR reposent exclusivement sur les données de la base (aucune donnée fictive).

export const fatanaSheets = [
  { code: "ENT01-FA01", name: "Moyen Modèle Charbon", cat: "Moyen Modèle", fuel: "Charbon de bois", mat: "Argile cuite avec coque métallique", price: "35 000 Ar", mass: "6.5 kg", eff: "32 %", saving: "41 %", chamber: "943 g", insert: "21 mm", shell: "1 mm", pot: "24 mm", dim: "Ø 26 cm × H 22 cm", life: "4 ans (estimation)", norm: "NMG 106-1/2025", status: "ok", units: 173 },
  { code: "ENT01-FA02", name: "Petit Modèle Charbon", cat: "Petit Modèle", fuel: "Charbon de bois", mat: "Argile cuite", price: "25 000 Ar", mass: "4.2 kg", eff: "32 %", saving: "36 %", chamber: "737 g", insert: "24 mm", shell: "2 mm", pot: "26 mm", dim: "Ø 29 cm × H 24 cm", life: "5 ans (estimation)", norm: "NMG 106-1/2025", status: "test", units: 173 },
  { code: "ENT01-FA03", name: "Modèle Bois de feu", cat: "Moyen Modèle", fuel: "Bois de feu", mat: "Tout métallique", price: "45 000 Ar", mass: "8.1 kg", eff: "28 %", saving: "47 %", chamber: "786 g", insert: "21 mm", shell: "2 mm", pot: "35 mm", dim: "Ø 32 cm × H 26 cm", life: "4 ans (estimation)", norm: "NMG 106-3/2025", status: "eval", units: 173 },
  { code: "ENT02-FA01", name: "Petit Modèle Charbon", cat: "Petit Modèle", fuel: "Charbon de bois", mat: "Argile cuite", price: "25 000 Ar", mass: "4.2 kg", eff: "31 %", saving: "37 %", chamber: "975 g", insert: "25 mm", shell: "1 mm", pot: "32 mm", dim: "Ø 26 cm × H 22 cm", life: "6 ans (estimation)", norm: "NMG 106-1/2025", status: "test", units: 126 },
  { code: "ENT02-FA03", name: "Modèle Biocharbon", cat: "Moyen Modèle", fuel: "Biocharbon", mat: "Argile cuite avec coque métallique", price: "38 000 Ar", mass: "6 kg", eff: "34 %", saving: "45 %", chamber: "831 g", insert: "19 mm", shell: "1 mm", pot: "33 mm", dim: "Ø 32 cm × H 26 cm", life: "4 ans (estimation)", norm: "NMG 106-1/2025", status: "missing", units: 126 },
  { code: "ENT05-FA01", name: "Moyen Modèle Charbon", cat: "Moyen Modèle", fuel: "Charbon de bois", mat: "Argile cuite avec coque métallique", price: "35 000 Ar", mass: "6.5 kg", eff: "33 %", saving: "46 %", chamber: "733 g", insert: "19 mm", shell: "1 mm", pot: "33 mm", dim: "Ø 26 cm × H 22 cm", life: "5 ans (estimation)", norm: "NMG 106-1/2025", status: "ok", units: 75 },
] as const;

export type Coverage = "covered" | "low" | "none" | "ongoing";
export const mapPoints: { name: string; lat: number; lng: number; cov: Coverage; sales: number; ent: string }[] = [
  { name: "Analamanga", lat: -18.9, lng: 47.5, cov: "low", sales: 143, ent: "Entreprise 1" },
  { name: "Vakinankaratra", lat: -19.9, lng: 46.9, cov: "low", sales: 142, ent: "Entreprise 1" },
  { name: "Itasy", lat: -19.0, lng: 46.7, cov: "low", sales: 140, ent: "Entreprise 1" },
  { name: "Atsinanana", lat: -18.2, lng: 49.3, cov: "low", sales: 87, ent: "Entreprise 2" },
  { name: "Boeny", lat: -16.2, lng: 46.0, cov: "low", sales: 40, ent: "Entreprise 4" },
  { name: "Diana", lat: -13.3, lng: 49.3, cov: "low", sales: 30, ent: "Entreprise 6" },
  { name: "Haute Matsiatra", lat: -21.5, lng: 47.1, cov: "low", sales: 57, ent: "Entreprise 3" },
  { name: "Atsimo-Andrefana", lat: -23.4, lng: 44.1, cov: "low", sales: 30, ent: "Entreprise 5" },
  { name: "Melaky", lat: -17.4, lng: 44.3, cov: "none", sales: 0, ent: "—" },
  { name: "Androy", lat: -25.0, lng: 45.5, cov: "none", sales: 0, ent: "—" },
];

export const demoScenarios = [
  ["Génération et impression QR", ["PHAOS > QR Management", "Entreprise 1, quantité 20", "Générer → prévisualiser la planche", "Imprimer / PDF", "Remettre à l'entreprise", "Consulter le journal"], "qr"],
  ["Étiquetage d'un Fatana", ["Entreprise 1 > Stocks", "Choisir un code attribué", "Associer un modèle et un lot", "Confirmer → affectation au stock"], "fiches"],
  ["Vente en direct", ["Mode commercial", "Scanner le QR imprimé (ou saisir l'identifiant)", "Créer un acheteur et un ménage fictifs", "Localisation GPS ou manuelle", "Enregistrer → récapitulatif"], "verif"],
  ["Confirmation et validation", ["Entreprise 1 > Transactions : confirmer la remise", "Enregistrer une sensibilisation", "PHAOS > Vérification : vérifier puis valider", "Constater la mise à jour PHAOS, institutionnelle et carte"], "verif"],
  ["Détection d'une double vente", ["Rescanner le même QR", "Alerte affichée, opération bloquée", "Anomalie enregistrée dans le centre d'alertes"], "alertes"],
  ["Collecte hors ligne", ["Activer « Hors ligne » ci-dessous", "Enregistrer une transaction", "« En attente de synchronisation »", "Synchroniser → contrôle des doublons"], "verif"],
  ["Analyse cartographique", ["Carte PHAOS", "Filtrer Entreprise 1, statut validé", "Cliquer une région → fiche territoriale", "Repérer les zones non couvertes"], "carte"],
  ["Rapport de résultats", ["Rapports & Résultats", "Choisir période, région, entreprises", "Générer → imprimer / PDF / CSV"], "rapports"],
] as const;
