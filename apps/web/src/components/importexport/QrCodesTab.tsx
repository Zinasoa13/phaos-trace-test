import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchImportHistory,
  fetchImportRows,
  type ImportHistoryItem,
} from '../../services/imports.api';
import { qrcodesApi, type QrActivationItem } from '../../services/qrcodes.api';
import KpiCard from '../ui/KpiCard';

type Tone = 'green' | 'amber' | 'red' | 'blue' | 'grey';

const STATUT_LABELS: Record<string, { label: string; tone: Tone }> = {
  'non-attribue': { label: 'Non attribué', tone: 'amber' },
  active: { label: 'Activé', tone: 'green' },
  bloque: { label: 'Bloqué', tone: 'red' },
  distribue: { label: 'Distribué', tone: 'blue' },
};

function StatutBadge({ statut }: { statut?: string }) {
  const meta = STATUT_LABELS[statut ?? ''] ?? { label: statut || 'Inconnu', tone: 'grey' as Tone };
  return <span className={`status-pill ${meta.tone}`}>{meta.label}</span>;
}

function ouvrirImpression(qr: QrActivationItem) {
  const fenetre = window.open('', '_blank', 'width=520,height=720');
  if (!fenetre) return;
  fenetre.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8" />
    <title>Impression QR ${qr.numero_serie}</title>
    <style>
      @page { size: A4; margin: 18mm; }
      body { font-family: system-ui, sans-serif; text-align: center; padding: 24px; color: #0f172a; }
      .card { border: 1px solid #cbd5e1; border-radius: 16px; padding: 28px; max-width: 360px; margin: 0 auto; }
      img { width: 260px; height: 260px; object-fit: contain; }
      h1 { font-size: 20px; margin: 0 0 4px; }
      .serie { font-family: ui-monospace, monospace; font-weight: 700; font-size: 14px; margin-top: 14px; }
      .code { font-family: ui-monospace, monospace; font-size: 11px; color: #475569; margin-top: 6px; word-break: break-all; }
      .lot { font-size: 12px; color: #475569; margin-top: 4px; }
    </style></head><body>
      <div class="card">
        <h1>PHAOS TRACE</h1>
        <p style="font-size:12px;color:#475569;margin:0 0 18px">Étiquette officielle produit</p>
        ${qr.url_image ? `<img src="${qr.url_image}" alt="QR code ${qr.numero_serie}" />` : '<p>Image indisponible</p>'}
        <div class="serie">${qr.numero_serie}</div>
        ${qr.reference_lot ? `<div class="lot">Lot : ${qr.reference_lot}</div>` : ''}
        <div class="code">${qr.code}</div>
      </div>
      <script>window.onload = function () { window.print(); };</script>
    </body></html>`);
  fenetre.document.close();
}

function telechargerBlob(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  URL.revokeObjectURL(url);
}

export default function QrCodesTab() {
  const [history, setHistory] = useState<ImportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [qrcodes, setQrCodes] = useState<QrActivationItem[]>([]);
  const [qrLoading, setQrLoading] = useState(true);
  const [qrError, setQrError] = useState('');
  const [filtre, setFiltre] = useState('');
  const [filtreStatut, setFiltreStatut] = useState('TOUS');
  const [filtreLot, setFiltreLot] = useState('TOUS');
  const [generationImportId, setGenerationImportId] = useState<string | null>(null);
  const requeteQrId = useRef(0);

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      setHistory(await fetchImportHistory());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur de chargement de l’historique');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const refreshQrCodes = useCallback(async () => {
    const requeteId = ++requeteQrId.current;
    setQrLoading(true);
    try {
      const data = await qrcodesApi.listerPourActivation();
      if (requeteId !== requeteQrId.current) return;
      setQrCodes(data);
      setQrError('');
    } catch (e) {
      if (requeteId !== requeteQrId.current) return;
      setQrError(e instanceof Error ? e.message : 'Erreur de chargement des QR codes');
    } finally {
      if (requeteId === requeteQrId.current) setQrLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshHistory();
    void refreshQrCodes();
    return () => { requeteQrId.current += 1; };
  }, [refreshHistory, refreshQrCodes]);

  const genererQrPourImport = async (item: ImportHistoryItem) => {
    setGenerationImportId(item.id);
    setError('');
    setMessage('');
    try {
      const rows = await fetchImportRows(item.id);
      const seriesConnues = new Set(qrcodes.map((qr) => qr.numero_serie));
      const seriesAGenerer = rows
        .map((row) => row.numero_serie)
        .filter((serie) => Boolean(serie) && !seriesConnues.has(serie));

      if (seriesAGenerer.length === 0) {
        setMessage('Tous les produits de ce lot disposent déjà d’un QR code.');
        return;
      }

      const resultat = await qrcodesApi.genererBatch(seriesAGenerer);
      setMessage(
        `${resultat.nombres_generes} QR code(s) généré(s) pour « ${item.nom_fichier} »` +
          (resultat.nombres_inconnus.length
            ? ` — ${resultat.nombres_inconnus.length} numéro(s) de série inconnu(s).`
            : '.'),
      );
      await refreshQrCodes();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de la génération des QR codes');
    } finally {
      setGenerationImportId(null);
    }
  };

  const lots = useMemo(
    () => Array.from(new Set(qrcodes.map((qr) => qr.reference_lot).filter((lot): lot is string => Boolean(lot)))).sort(),
    [qrcodes],
  );

  const qrFiltres = useMemo(() => {
    const recherche = filtre.trim().toLowerCase();
    return qrcodes.filter((qr) => {
      if (filtreStatut !== 'TOUS' && qr.statut !== filtreStatut) return false;
      if (filtreLot !== 'TOUS' && qr.reference_lot !== filtreLot) return false;
      if (!recherche) return true;
      return [qr.numero_serie, qr.code, qr.modele, qr.reference_lot]
        .filter(Boolean)
        .some((valeur) => String(valeur).toLowerCase().includes(recherche));
    });
  }, [qrcodes, filtre, filtreStatut, filtreLot]);

  const compteurs = useMemo(() => ({
    total: qrcodes.length,
    nonAttribues: qrcodes.filter((qr) => qr.statut === 'non-attribue').length,
    actives: qrcodes.filter((qr) => qr.statut === 'active').length,
    bloques: qrcodes.filter((qr) => qr.statut === 'bloque').length,
  }), [qrcodes]);

  const exporterToutesLesPlanches = async () => {
    if (lots.length === 0) {
      setError('Aucun lot disponible pour l’export PDF.');
      return;
    }
    try {
      for (const lot of lots) {
        const blob = await qrcodesApi.exporterPdfLot(lot);
        telechargerBlob(blob, `planches_etiquettes_${lot}.pdf`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec de l’export PDF.');
    }
  };

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="section-error">{error}</p>}
      {message && <p role="status" className="callout">{message}</p>}

      <section className="grid g4">
        <KpiCard label="QR codes" value={compteurs.total} color="blue" note="Périmètre global" />
        <KpiCard label="Non attribués" value={compteurs.nonAttribues} color="orange" note="Éligibles à l’activation" />
        <KpiCard label="Activés" value={compteurs.actives} color="green" note="Produits en stock" />
        <KpiCard label="Bloqués" value={compteurs.bloques} color="red" note="Anomalies graves" />
      </section>

      <section className="card" style={{ padding: 20 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Importer des produits</h2>
            <p className="sub" style={{ marginTop: 4 }}>
              Les produits restent en brouillon jusqu’à la génération des QR codes et à leur validation.
            </p>
          </div>
          <Link className="btn primary" to="/admin/produits">Ouvrir la section Produits</Link>
        </div>
      </section>

      <section className="card" style={{ padding: 20 }}>
        <h2>Historique des imports</h2>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr><th>Fichier</th><th>SHA-256</th><th>Lignes</th><th>Statut</th><th>Date</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id}>
                  <td>{item.nom_fichier}</td>
                  <td style={{ maxWidth: 260, overflowWrap: 'anywhere' }}>{item.empreinte_fichier}</td>
                  <td>{item.nombre_lignes}</td>
                  <td>{item.statut}</td>
                  <td>{new Date(item.date_creation).toLocaleString('fr-FR')}</td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/imports/${item.id}/review`}>Relire</Link>
                      <button className="link" disabled={generationImportId === item.id} onClick={() => void genererQrPourImport(item)}>
                        {generationImportId === item.id ? 'Génération…' : 'Générer QR'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!history.length && (
                <tr><td colSpan={6} className="empty-cell">{historyLoading ? 'Chargement de l’historique…' : 'Aucun produit importé.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ padding: 20 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>QR codes générés</h2>
            <p className="sub" style={{ marginTop: 4 }}>
              Images et codes stockés uniquement dans la base du SYSTÈME. Dolibarr ne reçoit jamais le QR code.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn" onClick={() => void exporterToutesLesPlanches()}>Export PDF A4</button>
            <Link className="btn primary" to="/admin/qrcodes/activation">Activer les QR codes</Link>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            placeholder="Rechercher (série, code, modèle, lot)…"
            style={{ maxWidth: 320 }}
          />
          <select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}>
            <option value="TOUS">Tous les statuts</option>
            <option value="non-attribue">Non attribués</option>
            <option value="active">Activés</option>
            <option value="bloque">Bloqués</option>
            <option value="distribue">Distribués</option>
          </select>
          <select value={filtreLot} onChange={(e) => setFiltreLot(e.target.value)}>
            <option value="TOUS">Tous les lots</option>
            {lots.map((lot) => <option key={lot} value={lot}>Lot : {lot}</option>)}
          </select>
          <button className="btn" onClick={() => void refreshQrCodes()} disabled={qrLoading}>
            {qrLoading ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>

        {qrError && <p role="alert" className="section-error">{qrError}</p>}

        <div style={{ overflowX: 'auto', marginTop: 14 }}>
          <table>
            <thead>
              <tr><th>Image</th><th>Code QR</th><th>N° série</th><th>Modèle</th><th>Lot</th><th>Statut</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {qrFiltres.map((qr) => (
                <tr key={qr.id}>
                  <td>
                    {qr.url_image
                      ? <img src={qr.url_image} alt={`QR ${qr.numero_serie}`} width={56} height={56} style={{ borderRadius: 6, border: '1px solid var(--line)' }} />
                      : <span className="empty-cell">—</span>}
                  </td>
                  <td className="mono" style={{ maxWidth: 220, overflowWrap: 'anywhere' }}>{qr.code}</td>
                  <td className="mono">{qr.numero_serie}</td>
                  <td>{qr.modele || '—'}</td>
                  <td>{qr.reference_lot || '—'}</td>
                  <td><StatutBadge statut={qr.statut} /></td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <button className="btn" onClick={() => ouvrirImpression(qr)}>IMPRIMER</button>
                      <Link to={`/products/search?q=${encodeURIComponent(qr.numero_serie)}`}>Fiche</Link>
                    </div>
                  </td>
                </tr>
              ))}
              {!qrFiltres.length && (
                <tr><td colSpan={7} className="empty-cell">{qrLoading ? 'Chargement des QR codes…' : 'Aucun QR code trouvé.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
