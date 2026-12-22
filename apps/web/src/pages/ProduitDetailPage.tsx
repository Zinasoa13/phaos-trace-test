import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { produitsApi, COULEURS_MOUVEMENT, LIBELLES_INCIDENT, type ProduitDetails, type ProductHistoryEvent } from '../services/produits.api';
import ProductHistoryTimeline from '../components/products/ProductHistoryTimeline';
import CarteTrajetProduit from '../components/products/CarteTrajetProduit';
import QrCodeImage from '../components/products/QrCodeImage';
import FoyerIcon from '../components/products/FoyerIcon';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import Modal from '../components/ui/Modal';

type Onglet = 'specifications' | 'historique' | 'carte' | 'documents' | 'qrcode';
const ONGLETS: Array<{ id: Onglet; titre: string }> = [
  { id: 'specifications', titre: 'Spécifications' },
  { id: 'historique', titre: 'Historique' },
  { id: 'carte', titre: 'Carte' },
  { id: 'documents', titre: 'Documents' },
  { id: 'qrcode', titre: 'QR Code' },
];

export default function ProduitDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [produit, setProduit] = useState<ProduitDetails | null>(null);
  const [erreur, setErreur] = useState('');
  const [historique, setHistorique] = useState<ProductHistoryEvent[]>([]);
  const [historiqueEnCours, setHistoriqueEnCours] = useState(true);
  const [erreurHistorique, setErreurHistorique] = useState('');
  const [onglet, setOnglet] = useState<Onglet>('specifications');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [purging, setPurging] = useState(false);

  useEffect(() => {
    let actif = true;
    setProduit(null);
    setErreur('');
    setHistorique([]);
    setOnglet('specifications');
    setHistoriqueEnCours(true);
    setErreurHistorique('');
    produitsApi.obtenir(id)
      .then((fiche) => { if (actif) setProduit(fiche); })
      .catch((e: Error) => { if (actif) setErreur(e.message); });
    produitsApi.obtenirHistorique(id)
      .then((events) => { if (actif) setHistorique(events); })
      .catch((e: Error) => { if (actif) setErreurHistorique(e.message); })
      .finally(() => { if (actif) setHistoriqueEnCours(false); });
    return () => { actif = false; };
  }, [id]);

  const preuves = useMemo(() => historique.flatMap((evenement) =>
    evenement.preuves.map((preuve) => ({ ...preuve, evenement: evenement.libelle }))), [historique]);

  if (erreur) return <WorkspaceLayout tag="· COOKTRACE — Fiche produit">
    <div className="product-detail-page"><p role="alert" className="section-error">{erreur}</p>
      <Link to="/products/search" className="btn">Retour à la recherche</Link>
    </div>
  </WorkspaceLayout>;
  if (!produit) return <WorkspaceLayout tag="· COOKTRACE — Fiche produit">
    <div className="product-detail-page" aria-live="polite"><div className="loading-state">Chargement de la fiche produit…</div></div>
  </WorkspaceLayout>;

  const lignes: [string, string | number | null | undefined][] = [
    ['Numéro de série', produit.numero_serie], ['Modèle', produit.modele], ['Catégorie', produit.categorie],
    ['Combustible', produit.combustible], ['Matériau', produit.materiau], ['Dimensions', produit.dimensions],
    ['Prix indicatif PHAOS', produit.prix_indicatif], ['Masse', produit.masse], ['Rendement', produit.rendement],
    ['Économie de combustible', produit.economie_combustible], ['Conformité', produit.statut_conformite],
    ['Stock', produit.statut_stock], ['Statut de vente', produit.statut_vente], ['Code QR', produit.codeQr?.code], ['Statut du QR', produit.codeQr?.statut],
    ['Référence lot', produit.reference_lot], ['Lot produit', produit.lotProduit?.code_lot],
    ['Fichier d’import', produit.lotImport?.nom_fichier], ['Statut de l’import', produit.lotImport?.statut],
  ];

  return <WorkspaceLayout tag="· COOKTRACE — Fiche produit">
  <div className="product-detail-page">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
      <Link to="/products/search" className="btn">← Retour à la recherche</Link>
      <button
        type="button"
        className="btn"
        style={{ color: 'var(--danger-text)', borderColor: 'var(--danger-border)' }}
        onClick={() => setConfirmOpen(true)}
      >
        Supprimer les données
      </button>
    </div>
    {confirmOpen && (
      <Modal title="Confirmer la suppression des données produits" onClose={() => !purging && setConfirmOpen(false)}>
        <p style={{ marginTop: 0 }}>
          Voulez-vous vraiment supprimer les produits importés (et leurs QR codes / distributions associés) en base de données ?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" className="btn" disabled={purging} onClick={() => setConfirmOpen(false)}>
            Annuler
          </button>
          <button
            type="button"
            className="btn primary"
            style={{ background: '#dc2626', borderColor: '#dc2626' }}
            disabled={purging}
            onClick={() => {
              setPurging(true);
              void produitsApi.supprimerProduitsImportes(produit.lotImport?.id)
                .then(() => navigate('/products/search'))
                .catch((e: unknown) => {
                  setErreur(e instanceof Error ? e.message : 'Suppression impossible.');
                  setConfirmOpen(false);
                })
                .finally(() => setPurging(false));
            }}
          >
            {purging ? 'Suppression…' : 'Confirmer la suppression'}
          </button>
        </div>
      </Modal>
    )}
    <div className="product-detail-heading"><div className="product-detail-title"><FoyerIcon size={56} /><div><h1 className="mb-2 mt-4 text-2xl font-semibold">Fiche produit · {produit.numero_serie}</h1><p className="mb-5 text-slate-600">{produit.modele}</p></div></div>
      <div className="product-statuses"><span className="status-pill blue">Stock : {produit.statut_stock || 'inconnu'}</span>{produit.statut_vente && <span className="status-pill green">{produit.statut_vente}</span>}<span className={`status-pill ${produit.codeQr?.statut === 'active' ? 'green' : produit.codeQr?.statut === 'bloque' ? 'red' : 'blue'}`}>QR : {produit.codeQr?.statut || 'non attribué'}</span><span className={`status-pill ${produit.statut_conformite === 'conforme' || produit.statut_conformite === 'valide' ? 'green' : produit.statut_conformite?.includes('majeur') ? 'red' : 'amber'}`}>Conformité : {produit.statut_conformite || 'inconnue'}</span></div>
    </div>
    {produit.dolibarr_indisponible && <aside role="status" className="mb-5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
      {produit.message_information || 'Données commerciales Dolibarr indisponibles. Les données locales PHAOS sont affichées.'}
    </aside>}

    <div role="tablist" aria-label="Sections de la fiche produit" className="mb-6 flex flex-wrap gap-2 border-b pb-3">
      {ONGLETS.map((item) => <button key={item.id} id={`tab-${item.id}`} role="tab" type="button"
        aria-selected={onglet === item.id} aria-controls={`panel-${item.id}`} onClick={() => setOnglet(item.id)}
        className={`rounded-lg px-4 py-2 text-sm font-semibold ${onglet === item.id ? 'bg-blue-700 text-white' : 'border bg-white text-slate-700 hover:bg-slate-50'}`}>
        {item.titre}
      </button>)}
    </div>

    <section id={`panel-${onglet}`} role="tabpanel" aria-labelledby={`tab-${onglet}`}>
      {onglet === 'specifications' && <div className="space-y-6">
        <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-5">
          <h2 className="mb-3 text-lg font-semibold">Informations commerciales · Dolibarr</h2>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-500">Libellé</dt><dd className="font-medium">{produit.donnees_commerciales.libelle || 'Non renseigné'}</dd></div>
            <div><dt className="text-sm text-slate-500">Prix de référence</dt><dd className="font-medium">{produit.donnees_commerciales.prix_reference ?? 'Non renseigné'}</dd></div>
            {produit.donnees_commerciales.reference && <div><dt className="text-sm text-slate-500">Référence Dolibarr</dt><dd className="font-medium">{produit.donnees_commerciales.reference}</dd></div>}
            <div className="sm:col-span-2"><dt className="text-sm text-slate-500">Description</dt><dd className="whitespace-pre-wrap">{produit.donnees_commerciales.description || 'Aucune description'}</dd></div>
          </dl>
        </section>
        {produit.situation && (() => {
          const s = produit.situation;
          const date = (d: string) => new Date(d).toLocaleDateString('fr-FR');
          return <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5">
            <h2 className="mb-3 text-lg font-semibold">Situation actuelle du produit</h2>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><dt className="text-sm text-slate-500">Bénéficiaire actuel</dt>
                <dd className="font-medium">{s.possesseur ? `${s.possesseur.nom} (${s.possesseur.type})` : 'Aucun — produit non détenu (stock PHAOS / retourné / rebut)'}</dd></div>
              <div><dt className="text-sm text-slate-500">Dernier mouvement</dt>
                <dd className="font-medium">{s.dernier_mouvement ? (() => {
                  const c = COULEURS_MOUVEMENT[s.dernier_mouvement.type] ?? { bg: 'rgba(148,163,184,0.15)', border: 'rgba(148,163,184,0.5)', text: '#94a3b8' };
                  return <><span style={{ display: 'inline-block', padding: '2px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, background: c.bg, border: `1px solid ${c.border}`, color: c.text }}>{s.dernier_mouvement.type}</span> <span className="text-slate-500">· {date(s.dernier_mouvement.date)}</span></>;
                })() : 'Aucun mouvement enregistré'}</dd></div>
              <div><dt className="text-sm text-slate-500">Responsable du mouvement</dt>
                <dd className="font-medium">{s.dernier_mouvement ? `${s.dernier_mouvement.responsable ?? 'Non renseigné'} — ${s.dernier_mouvement.fonction_responsable}` : '—'}</dd></div>
              <div><dt className="text-sm text-slate-500">Garantie</dt>
                <dd className="font-medium">{s.garantie ? `${s.garantie.statut === 'actif' ? 'Active' : 'Expirée'} · ${Math.round(s.garantie.pourcentage_restant)} % restant · expire le ${date(s.garantie.date_expiration)}` : s.dernier_mouvement?.type === 'Rebut' ? 'Sans garantie — produit rebuté' : s.dernier_mouvement?.type === 'Retour' ? 'Sans garantie — produit retourné' : 'Aucune garantie activée'}</dd></div>
              {s.incident && <div className="sm:col-span-2"><dt className="text-sm text-red-700">Incident signalé</dt>
                <dd className="font-medium text-red-800">{(s.incident.detail && LIBELLES_INCIDENT[s.incident.detail]) || s.incident.detail || 'Incident'} · {date(s.incident.date)} · ménage {s.incident.menage}</dd></div>}
            </dl>
          </section>;
        })()}
        <section>
          <h2 className="mb-3 text-lg font-semibold">Traçabilité et caractéristiques PHAOS</h2>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">{lignes.filter(([, valeur]) => valeur !== undefined && valeur !== null).map(([label, valeur]) =>
            <div key={label} className="rounded-lg border p-4"><dt className="text-sm text-slate-500">{label}</dt><dd className="font-medium">{valeur}</dd></div>
          )}</dl>
        </section>
      </div>}
      {onglet === 'historique' && <ProductHistoryTimeline evenements={historique} chargement={historiqueEnCours} erreur={erreurHistorique} />}
      {onglet === 'carte' && <CarteTrajetProduit produitId={produit.id} />}
      {onglet === 'documents' && <section className="space-y-3">
        <h2 className="text-lg font-semibold">Documents et pièces de preuve</h2>
        {preuves.length === 0 ? <p className="rounded-lg border p-4 text-slate-600">Aucune pièce justificative associée à cet historique.</p> :
          <ul className="grid gap-3 sm:grid-cols-2">{preuves.map((preuve) => <li key={preuve.id} className="rounded-lg border p-4">
            {preuve.type_mime.startsWith('image/') && <a href={preuve.url_fichier} target="_blank" rel="noreferrer" aria-label={`Ouvrir la preuve ${preuve.evenement}`}>
              <img src={preuve.url_fichier} alt="" className="mb-3 max-h-56 w-full rounded object-contain" />
            </a>}
            <p className="font-medium">{preuve.evenement}</p>
            <p className="text-sm text-slate-500">{preuve.type_source} · {new Date(preuve.date_capture).toLocaleString('fr-FR')}</p>
            <a href={preuve.url_fichier} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-blue-700">Ouvrir le document</a>
          </li>)}</ul>}
      </section>}
      {onglet === 'qrcode' && <section className="space-y-4">
        <h2 className="text-lg font-semibold">QR Code du produit</h2>
        {produit.codeQr?.code ? (
          <div className="flex flex-wrap items-center gap-5 rounded-xl border p-5">
            <QrCodeImage
              code={produit.codeQr.code}
              alt={`QR code du produit ${produit.numero_serie}`}
              size={220}
            />
            <div>
              <p className="font-semibold">{produit.numero_serie}</p>
              <p className="text-sm text-slate-600">{produit.modele}</p>
              <code className="mt-2 block break-all text-sm">{produit.codeQr.code}</code>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border p-4 text-slate-600">Aucun QR code n’est associé à ce produit.</p>
        )}
      </section>}
    </section>
  </div>
  </WorkspaceLayout>;
}
