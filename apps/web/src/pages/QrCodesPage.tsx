import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import QrCodeImage from '../components/products/QrCodeImage';
import { qrcodesApi, type QrActivationItem, type StatutQrItem } from '../services/qrcodes.api';
import { useAuthStore } from '../store/auth.store';

/** Nombre de QR codes affichés (et exportés en PDF) par tranche. */
const TAILLE_PAGE = 5;

type FiltreStatutQr = 'tous' | StatutQrItem;

/** Statuts d'un QR code, dans l'ordre de son cycle de vie. */
const STATUTS_QR: Array<{ valeur: StatutQrItem; libelle: string; ton: 'grey' | 'green' | 'blue' | 'red' }> = [
  { valeur: 'non-attribue', libelle: 'Non attribué', ton: 'grey' },
  { valeur: 'active', libelle: 'Activé', ton: 'green' },
  { valeur: 'distribue', libelle: 'Distribué', ton: 'blue' },
  { valeur: 'bloque', libelle: 'Bloqué', ton: 'red' },
];

/** Seuls les QR codes non attribués peuvent être exportés en PDF (impression des étiquettes). */
const STATUT_EXPORTABLE: StatutQrItem = 'non-attribue';

function formaterDate(value?: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? value
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(parsed);
}

export default function QrCodesPage() {
  const isEntreprise = useAuthStore((state) => state.role)?.toUpperCase() === 'RESPONSABLE_ENTREPRISE';
  const [qrcodes, setQrCodes] = useState<QrActivationItem[]>([]);
  const [recherche, setRecherche] = useState('');
  const [filtreStatut, setFiltreStatut] = useState<FiltreStatutQr>('tous');
  const [page, setPage] = useState(0);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [exportEnCours, setExportEnCours] = useState(false);

  const charger = useCallback(() => {
    setChargement(true);
    setErreur('');
    const request = isEntreprise
      ? qrcodesApi.listerPourEntreprise()
      : qrcodesApi.listerPourActivation();
    void request
      .then(setQrCodes)
      .catch((e: unknown) => {
        setErreur(e instanceof Error ? e.message : 'Impossible de charger les QR codes.');
      })
      .finally(() => setChargement(false));
  }, [isEntreprise]);

  useEffect(() => {
    charger();
  }, [charger]);

  const compteursStatut = useMemo(() => {
    const compteurs = new Map<StatutQrItem, number>();
    for (const qr of qrcodes) compteurs.set(qr.statut, (compteurs.get(qr.statut) ?? 0) + 1);
    return compteurs;
  }, [qrcodes]);

  const qrcodesFiltres = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase();
    return qrcodes.filter((qr) => {
      if (filtreStatut !== 'tous' && qr.statut !== filtreStatut) return false;
      if (!terme) return true;
      return [qr.numero_serie, qr.code, qr.modele, qr.reference_lot]
        .filter(Boolean)
        .some((valeur) => String(valeur).toLocaleLowerCase().includes(terme));
    });
  }, [qrcodes, recherche, filtreStatut]);
  const exportAutorise = filtreStatut === STATUT_EXPORTABLE;
  const nombrePages = Math.ceil(qrcodesFiltres.length / TAILLE_PAGE);
  const pageCourante = Math.min(page, Math.max(0, nombrePages - 1));
  const debutTranche = pageCourante * TAILLE_PAGE;
  const qrcodesPage = qrcodesFiltres.slice(debutTranche, debutTranche + TAILLE_PAGE);
  const libelleTranche = `QR ${debutTranche + 1}–${debutTranche + qrcodesPage.length} sur ${qrcodesFiltres.length}`;

  const exporterTranchePdf = async () => {
    const exportables = qrcodesPage.filter((qr) => qr.statut === STATUT_EXPORTABLE);
    if (!exportAutorise || exportables.length === 0) return;
    setExportEnCours(true);
    setErreur('');
    try {
      const blob = await qrcodesApi.exporterPdfSelection(
        exportables.map((qr) => qr.id),
        `Tranche ${pageCourante + 1}/${nombrePages} · ${libelleTranche}`,
      );
      const url = URL.createObjectURL(blob);
      const lien = document.createElement('a');
      lien.href = url;
      lien.download = `qr-codes-tranche-${pageCourante + 1}.pdf`;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: unknown) {
      setErreur(e instanceof Error ? e.message : 'Impossible d’exporter la tranche en PDF.');
    } finally {
      setExportEnCours(false);
    }
  };

  const navigation = nombrePages > 1 && (
    <nav
      className="row"
      style={{ justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginTop: 16 }}
      aria-label="Navigation par tranche de QR codes"
    >
      <button
        type="button"
        className="btn"
        disabled={pageCourante === 0}
        onClick={() => setPage(pageCourante - 1)}
        aria-label="Tranche précédente"
        title="Tranche précédente"
      >
        <ChevronsLeft size={16} />
      </button>
      <label className="row" style={{ gap: 6, alignItems: 'center' }}>
        Tranche
        <input
          type="number"
          min={1}
          max={nombrePages}
          value={pageCourante + 1}
          onChange={(event) => {
            const valeur = Number(event.target.value);
            if (Number.isFinite(valeur)) {
              setPage(Math.min(nombrePages, Math.max(1, Math.trunc(valeur))) - 1);
            }
          }}
          style={{ width: 72 }}
          aria-label="Numéro de tranche"
        />
        <span aria-live="polite">sur {nombrePages}</span>
      </label>
      <button
        type="button"
        className="btn"
        disabled={pageCourante + 1 >= nombrePages}
        onClick={() => setPage(pageCourante + 1)}
        aria-label="Tranche suivante"
        title="Tranche suivante"
      >
        <ChevronsRight size={16} />
      </button>
    </nav>
  );

  return (
    <WorkspaceLayout tag="· COOKTRACE — QR Code">
      <header className="page-heading">
        <div>
          <h1>QR Code</h1>
          <p className="sub">
            Les codes restent enregistrés en texte dans la base ; leurs images sont chargées depuis le stockage QR.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {exportAutorise && (
            <button
              type="button"
              className="btn dark"
              onClick={() => void exporterTranchePdf()}
              disabled={chargement || exportEnCours || qrcodesPage.length === 0}
              title="Exporte en PDF les QR codes non attribués de la tranche affichée"
            >
              {exportEnCours ? 'Export PDF…' : 'Exporter cette tranche en PDF'}
            </button>
          )}
          <button type="button" className="btn" onClick={charger} disabled={chargement}>
            {chargement ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>
      </header>

      <section className="card" style={{ padding: 20 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'end', gap: 12, flexWrap: 'wrap' }}>
          <label className="field" style={{ flex: '1 1 320px', maxWidth: 480, margin: 0 }}>
            Rechercher
            <input
              id="recherche-qr"
              type="search"
              value={recherche}
              onChange={(event) => {
                setRecherche(event.target.value);
                setPage(0);
              }}
              placeholder="Numéro de série, code, modèle ou lot…"
            />
          </label>
          <label className="field" style={{ flex: '0 1 240px', margin: 0 }}>
            Statut
            <select
              value={filtreStatut}
              onChange={(event) => {
                setFiltreStatut(event.target.value as FiltreStatutQr);
                setPage(0);
              }}
            >
              <option value="tous">Tous les statuts ({qrcodes.length})</option>
              {STATUTS_QR.map((statut) => (
                <option key={statut.valeur} value={statut.valeur}>
                  {statut.libelle} ({compteursStatut.get(statut.valeur) ?? 0})
                </option>
              ))}
            </select>
          </label>
          {qrcodesFiltres.length > 0 && (
            <small className="cell-secondary">
              Tranche {pageCourante + 1} sur {nombrePages} · {libelleTranche}
            </small>
          )}
        </div>

        {!exportAutorise && !chargement && (compteursStatut.get(STATUT_EXPORTABLE) ?? 0) > 0 && (
          <p className="cell-secondary" style={{ marginTop: 10 }}>
            L’export PDF est réservé aux QR codes non attribués.{' '}
            <button
              type="button"
              className="link"
              style={{ color: 'var(--orange)' }}
              onClick={() => {
                setFiltreStatut(STATUT_EXPORTABLE);
                setPage(0);
              }}
            >
              Afficher les QR non attribués
            </button>
          </p>
        )}

        {erreur && <p role="alert" className="section-error">{erreur}</p>}
        {chargement && <p role="status">Chargement des QR codes…</p>}
        {!chargement && !erreur && qrcodesFiltres.length === 0 && (
          <p className="sub">
            {filtreStatut === 'tous'
              ? 'Aucun QR code trouvé.'
              : `Aucun QR code « ${STATUTS_QR.find((s) => s.valeur === filtreStatut)?.libelle} » trouvé.`}
          </p>
        )}

        {!chargement && qrcodesPage.length > 0 && (
          <>
            <div className="mt-5 table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>QR Code</th>
                    <th>Produit</th>
                    <th>Lot</th>
                    <th>Statut</th>
                    <th>Date d’activation / création</th>
                  </tr>
                </thead>
                <tbody>
                  {qrcodesPage.map((qr) => (
                    <tr key={qr.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <QrCodeImage code={qr.code} alt={`QR code ${qr.numero_serie}`} size={48} />
                          <code className="break-all text-xs">{qr.code}</code>
                        </div>
                      </td>
                      <td>
                        <strong>{qr.numero_serie}</strong>
                        <div className="cell-secondary">{qr.modele || 'Modèle non renseigné'}</div>
                      </td>
                      <td>{qr.reference_lot || '—'}</td>
                      <td>
                        {(() => {
                          const statut = STATUTS_QR.find((s) => s.valeur === qr.statut);
                          return (
                            <span className={`status-pill ${statut?.ton ?? 'grey'}`}>
                              {statut?.libelle ?? qr.statut}
                            </span>
                          );
                        })()}
                      </td>
                      <td>{formaterDate(qr.date_activation || qr.date_generation)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {navigation}
          </>
        )}
      </section>
    </WorkspaceLayout>
  );
}
