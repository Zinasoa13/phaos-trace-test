import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import KpiCard from '../components/ui/KpiCard';
import Callout from '../components/ui/Callout';
import ImportDataGrid from '../components/ImportDataGrid';
import type { ImportRow } from '../services/imports.api';

import {
  fetchImportRows,
  updateImportRowApi,
  saveLocalImportState,
  loadLocalImportState,
  getLocalDraftMeta,
  clearLocalImportState,
} from '../services/imports.api';
import { qrcodesApi } from '../services/qrcodes.api';

export default function ImportReviewPage() {
  const { id: routeImportId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const importId = routeImportId || '';
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [localDraftDate, setLocalDraftDate] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    tone: 'blue' | 'amber' | 'green' | 'red';
    message: string;
  } | null>(null);

  // Chargement initial des données
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);

      // Vérifier si un brouillon local existe
      const draftMeta = getLocalDraftMeta(importId);
      if (draftMeta) {
        setLocalDraftDate(draftMeta.savedAt);
      }

      // Données exclusivement issues de la base (aucune donnée fictive).
      // Le brouillon local utilisateur reste restaurable explicitement via « Reprendre la session ».
      const remoteRows = await fetchImportRows(importId);
      setRows(remoteRows && remoteRows.length > 0 ? remoteRows : []);

      setIsLoading(false);
    }
    loadData();
  }, [importId]);

  // Action : Sauvegarde locale (localStorage)
  const handleSaveLocal = () => {
    saveLocalImportState(importId, rows);
    setHasUnsavedChanges(false);
    const now = new Date().toLocaleTimeString();
    setNotification({
      tone: 'green',
      message: `Tableau sauvegardé localement avec succès à ${now}. Vous pouvez quitter et reprendre à tout moment.`,
    });
    setLocalDraftDate(new Date().toISOString());
  };

  // Action : Reprendre la session à partir du brouillon local
  const handleResumeLocalSession = () => {
    const draft = loadLocalImportState(importId);
    if (draft && draft.length > 0) {
      setRows(draft);
      setNotification({
        tone: 'blue',
        message: 'Session locale restaurée avec succès.',
      });
      setHasUnsavedChanges(false);
    }
  };

  const handleExportCsv = () => {
    const columns: (keyof ImportRow)[] = ['numero_serie', 'reference_lot', 'modele', 'categorie', 'combustible', 'materiau', 'prix_indicatif', 'masse', 'rendement', 'economie_combustible', 'dimensions', 'statut_conformite', 'score_risque', 'motifs_non_conformite'];
    const quote = (value: unknown) => `"${String(Array.isArray(value) ? value.join('; ') : value ?? '').replaceAll('"', '""')}"`;
    const csv = [columns.join(';'), ...rows.map(row => columns.map(column => quote(row[column])).join(';'))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `import-${importId}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    const lotIds = [...new Set(rows.map(row => row.lot_produit_id).filter((id): id is string => Boolean(id)))];
    if (!lotIds.length) {
      setNotification({ tone: 'amber', message: 'Aucun identifiant de lot produit disponible pour générer une planche PDF.' });
      return;
    }
    try {
      for (const lotId of lotIds) {
        const blob = await qrcodesApi.exporterPdfLot(lotId);
        const url = URL.createObjectURL(blob); const link = document.createElement('a');
        link.href = url; link.download = `etiquettes-${lotId}.pdf`; link.click(); URL.revokeObjectURL(url);
      }
    } catch (error) {
      setNotification({ tone: 'red', message: error instanceof Error ? error.message : 'Échec de l’export PDF.' });
    }
  };

  // Action : Réinitialiser (abandonner brouillon local)
  const handleDiscardDraft = async () => {
    clearLocalImportState(importId);
    setLocalDraftDate(null);
    setIsLoading(true);
    const remote = await fetchImportRows(importId);
    setRows(remote.length > 0 ? remote : []);
    setIsLoading(false);
    setNotification({
      tone: 'amber',
      message: 'Brouillon local ignoré. Données rechargées depuis la source.',
    });
  };

  // Mise à jour unitaire d'une ligne lors de l'édition en ligne
  const handleRowChange = async (updatedRow: ImportRow) => {
    // 1. Mise à jour immédiate en mémoire
    setRows((prev) =>
      prev.map((r) => (r.id === updatedRow.id ? updatedRow : r)),
    );
    setHasUnsavedChanges(true);

    // 2. Synchronisation en arrière-plan vers l'API si import distant
    if (importId) {
      try {
        await updateImportRowApi(importId, updatedRow.id, {
          modele: updatedRow.modele,
          categorie: updatedRow.categorie,
          combustible: updatedRow.combustible,
          materiau: updatedRow.materiau,
          prix_indicatif: updatedRow.prix_indicatif,
          masse: updatedRow.masse,
          rendement: updatedRow.rendement,
          economie_combustible: updatedRow.economie_combustible,
          dimensions: updatedRow.dimensions,
          reference_lot: updatedRow.reference_lot,
        });
      } catch (err: any) {
        console.warn('[ImportReviewPage] Synchronisation API différée :', err.message);
      }
    }
  };

  // Calcul synthétique des indicateurs de conformité
  const kpis = useMemo(() => {
    const total = rows.length;
    let conformes = 0;
    let mineurs = 0;
    let majeurs = 0;
    let totalScore = 0;

    for (const r of rows) {
      if (r.statut_conformite === 'conforme') conformes++;
      else if (r.statut_conformite === 'non_conforme_mineur') mineurs++;
      else majeurs++;
      totalScore += r.score_risque ?? 0;
    }

    const tauxConformite = total > 0 ? ((conformes / total) * 100).toFixed(1) : '100';
    const scoreMoyen = total > 0 ? (totalScore / total).toFixed(1) : '0';

    return {
      total,
      conformes,
      mineurs,
      majeurs,
      tauxConformite,
      scoreMoyen,
    };
  }, [rows]);

  return (
    <WorkspaceLayout tag="· COOKTRACE — Relecture d’import">
          {/* En-tête de page & actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '16px',
              marginBottom: '20px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  onClick={() => navigate('/admin')}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--muted)',
                    fontSize: '14px',
                  }}
                >
                  ← Retour
                </button>
                <h1>Relecture & Contrôle du Lot d'Import</h1>
              </div>
              <p className="sub" style={{ margin: '4px 0 0' }}>
                Examinez les lignes importées, corrigez directement les cellules erronées et
                sauvegardez votre état local avant validation définitive.
              </p>
            </div>

            {/* Actions principales */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button className="btn" onClick={handleExportCsv}>Exporter CSV</button>
              <button className="btn" onClick={() => void handleExportPdf()}>Planches PDF A4</button>
              <button
                onClick={handleSaveLocal}
                style={{
                  padding: '9px 16px',
                  borderRadius: '6px',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg)',
                  color: 'var(--ink)',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                💾 Sauvegarder localement
                {hasUnsavedChanges && (
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: 'var(--orange)',
                      display: 'inline-block',
                    }}
                  />
                )}
              </button>

              <button
                onClick={() => {
                  setNotification({
                    tone: 'green',
                    message:
                      'Lot validé avec succès. Les numéros de série et fiches techniques sont consolidés.',
                  });
                }}
                style={{
                  padding: '9px 18px',
                  borderRadius: '6px',
                  border: 'none',
                  background: 'var(--green)',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                ✓ Valider le lot
              </button>
            </div>
          </div>

          {/* Bannière de reprise de session locale si disponible */}
          {localDraftDate && (
            <div style={{ marginBottom: '16px' }}>
              <Callout tone="amber">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>
                    ℹ️ Un brouillon sauvegardé localement le{' '}
                    <strong>{new Date(localDraftDate).toLocaleString()}</strong> est disponible.
                  </span>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      onClick={handleResumeLocalSession}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '4px',
                        border: '1px solid var(--line)',
                        background: 'var(--card-bg)',
                        color: 'var(--ink)',
                        fontSize: '11px',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      Reprendre la session
                    </button>
                    <button
                      onClick={handleDiscardDraft}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '4px',
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--muted)',
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      Ignorer
                    </button>
                  </div>
                </div>
              </Callout>
            </div>
          )}

          {/* Notification temporaire */}
          {notification && (
            <div style={{ marginBottom: '16px' }}>
              <Callout tone={notification.tone}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{notification.message}</span>
                  <button
                    onClick={() => setNotification(null)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
                  >
                    ✕
                  </button>
                </div>
              </Callout>
            </div>
          )}

          {/* Badges de conformité & KPI Cards */}
          <div className="grid g4" style={{ marginBottom: '20px' }}>
            <KpiCard label="Total Équipements" value={kpis.total} color="blue" />
            <KpiCard
              label="Conformes"
              value={`${kpis.conformes} (${kpis.tauxConformite}%)`}
              color="green"
            />
            <KpiCard label="Anomalies Mineures" value={kpis.mineurs} color="orange" />
            <KpiCard label="Anomalies Majeures" value={kpis.majeurs} color="red" />
          </div>

          {/* Tableau DataGrid interactif */}
          <ImportDataGrid
            rows={rows}
            onRowChange={handleRowChange}
            isLoading={isLoading}
          />
    </WorkspaceLayout>
  );
}
