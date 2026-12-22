import { useState, useMemo } from 'react';
import Badge from './ui/Badge';

import type { Tone } from './ui/Badge';

import type {
  ImportRow,
  StatutConformite,
} from '../services/imports.api';

import { calculateClientCompliance } from '../services/imports.api';

interface ImportDataGridProps {
  rows: ImportRow[];
  onRowChange: (updatedRow: ImportRow) => void;
  isLoading?: boolean;
}

type SortField =
  | 'numero_serie'
  | 'modele'
  | 'categorie'
  | 'prix_indicatif'
  | 'rendement'
  | 'economie_combustible'
  | 'statut_conformite'
  | 'score_risque';

export default function ImportDataGrid({
  rows,
  onRowChange,
  isLoading = false,
}: ImportDataGridProps) {
  // Filtres & Recherche
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatut, setFilterStatut] = useState<string>('TOUS');

  // Tri
  const [sortField, setSortField] = useState<SortField>('numero_serie');
  const [sortAsc, setSortAsc] = useState(true);

  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Édition en ligne : { rowId, field }
  const [editingCell, setEditingCell] = useState<{
    rowId: string;
    field: keyof ImportRow;
  } | null>(null);
  const [cellValue, setCellValue] = useState<string>('');

  // Surlignage de la ligne sélectionnée
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  // 1. Filtrage
  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      // Filtre statut
      if (filterStatut !== 'TOUS' && r.statut_conformite !== filterStatut) {
        return false;
      }
      // Recherche textuelle
      if (searchTerm.trim() !== '') {
        const q = searchTerm.toLowerCase();
        const matchesSerial = r.numero_serie.toLowerCase().includes(q);
        const matchesModel = r.modele?.toLowerCase().includes(q);
        const matchesCat = r.categorie?.toLowerCase().includes(q);
        const matchesLot = r.reference_lot?.toLowerCase().includes(q);
        return matchesSerial || matchesModel || matchesCat || matchesLot;
      }
      return true;
    });
  }, [rows, filterStatut, searchTerm]);

  // 2. Tri
  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAsc ? valA - valB : valB - valA;
      }
      return sortAsc
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });
  }, [filteredRows, sortField, sortAsc]);

  // 3. Pagination
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, currentPage, pageSize]);

  // Gestion du clic sur en-tête pour trier
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  // Démarrer l'édition en ligne
  const startEditing = (rowId: string, field: keyof ImportRow, initialValue: any) => {
    // Interdiction formelle d'éditer le numéro de série
    if (field === 'numero_serie') return;

    setEditingCell({ rowId, field });
    setCellValue(initialValue !== undefined && initialValue !== null ? String(initialValue) : '');
  };

  // Valider la modification d'une cellule avec recalcul temps réel de la conformité
  const commitEdit = (row: ImportRow) => {
    if (!editingCell) return;
    const { field } = editingCell;

    let parsedVal: any = cellValue.trim();
    if (
      field === 'prix_indicatif' ||
      field === 'masse' ||
      field === 'rendement' ||
      field === 'economie_combustible'
    ) {
      const num = parseFloat(parsedVal.replace(',', '.'));
      parsedVal = isNaN(num) ? undefined : num;
    }

    // Clone de la ligne avec la nouvelle valeur
    const updatedRow: ImportRow = {
      ...row,
      [field]: parsedVal,
    };

    // Recalcul en temps réel de la conformité
    const reeval = calculateClientCompliance(updatedRow);
    updatedRow.statut_conformite = reeval.statut_conformite;
    updatedRow.score_risque = reeval.score_risque;
    updatedRow.motifs_non_conformite = reeval.motifs;

    onRowChange(updatedRow);
    setEditingCell(null);
  };

  const cancelEdit = () => {
    setEditingCell(null);
  };

  // Helper pour badge de conformité
  const getBadgeProps = (statut: StatutConformite): { tone: Tone; label: string } => {
    switch (statut) {
      case 'conforme':
        return { tone: 'green', label: 'Conforme' };
      case 'non_conforme_mineur':
        return { tone: 'amber', label: 'Anomalie Mineure' };
      case 'non_conforme_majeur':
        return { tone: 'red', label: 'Anomalie Majeure' };
      default:
        return { tone: 'grey', label: 'En attente' };
    }
  };

  return (
    <div className="card" style={{ padding: '16px', overflow: 'hidden' }}>
      {/* Barre d'outils supérieure : recherche, filtre conformité, taille de page */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flex: 1, minWidth: '280px' }}>
          <input
            type="text"
            placeholder="Rechercher (série, modèle, lot)..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '7px 12px',
              borderRadius: '6px',
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
              fontSize: '12px',
              flex: 1,
              maxWidth: '320px',
            }}
          />

          <select
            value={filterStatut}
            onChange={(e) => {
              setFilterStatut(e.target.value);
              setPage(1);
            }}
            style={{
              padding: '7px 10px',
              borderRadius: '6px',
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
              fontSize: '12px',
            }}
          >
            <option value="TOUS">Tous les statuts ({rows.length})</option>
            <option value="conforme">Conformes</option>
            <option value="non_conforme_mineur">Anomalies Mineures</option>
            <option value="non_conforme_majeur">Anomalies Majeures</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', color: 'var(--muted)' }}>Lignes par page :</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            style={{
              padding: '6px 8px',
              borderRadius: '6px',
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
              fontSize: '12px',
            }}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {/* Tableau DataGrid */}
      <div style={{ overflowX: 'auto', border: '1px solid var(--line)', borderRadius: '8px' }}>
        <table>
          <thead>
            <tr style={{ background: 'var(--soft)' }}>
              <th
                onClick={() => handleSort('numero_serie')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                N° Série (Fixe 🔒) {sortField === 'numero_serie' && (sortAsc ? '▲' : '▼')}
              </th>
              <th
                onClick={() => handleSort('modele')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Modèle ✎ {sortField === 'modele' && (sortAsc ? '▲' : '▼')}
              </th>
              <th style={{ whiteSpace: 'nowrap' }}>Catégorie ✎</th>
              <th style={{ whiteSpace: 'nowrap' }}>Combustible ✎</th>
              <th
                onClick={() => handleSort('prix_indicatif')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Prix HT ✎ {sortField === 'prix_indicatif' && (sortAsc ? '▲' : '▼')}
              </th>
              <th style={{ whiteSpace: 'nowrap' }}>Masse (kg) ✎</th>
              <th
                onClick={() => handleSort('rendement')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Rendement (%) ✎ {sortField === 'rendement' && (sortAsc ? '▲' : '▼')}
              </th>
              <th
                onClick={() => handleSort('economie_combustible')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Économie (%) ✎ {sortField === 'economie_combustible' && (sortAsc ? '▲' : '▼')}
              </th>
              <th style={{ whiteSpace: 'nowrap' }}>Dimensions ✎</th>
              <th
                onClick={() => handleSort('statut_conformite')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Conformité {sortField === 'statut_conformite' && (sortAsc ? '▲' : '▼')}
              </th>
              <th
                onClick={() => handleSort('score_risque')}
                style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}
              >
                Risque {sortField === 'score_risque' && (sortAsc ? '▲' : '▼')}
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px', color: 'var(--muted)' }}>
                  Chargement des lignes d'import...
                </td>
              </tr>
            ) : paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '30px', color: 'var(--muted)' }}>
                  {rows.length === 0 ? 'Aucun produit importé.' : 'Aucune ligne ne correspond aux critères de recherche.'}
                </td>
              </tr>
            ) : (
              paginatedRows.map((row) => {
                const badge = getBadgeProps(row.statut_conformite);
                const isSelected = selectedRowId === row.id;

                // Surlignage selon conformité
                let rowBg = 'transparent';
                if (row.statut_conformite === 'non_conforme_majeur') {
                  rowBg = 'rgba(239, 68, 68, 0.08)';
                } else if (row.statut_conformite === 'non_conforme_mineur') {
                  rowBg = 'rgba(245, 158, 11, 0.08)';
                }

                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedRowId(row.id)}
                    style={{
                      background: isSelected ? 'var(--peach)' : rowBg,
                      cursor: 'pointer',
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    {/* Numéro de série NON MODIFIABLE */}
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--ink)' }}>
                      {row.numero_serie}
                    </td>

                    {/* Modèle éditable */}
                    <td>
                      {editingCell?.rowId === row.id && editingCell.field === 'modele' ? (
                        <input
                          autoFocus
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '100px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'modele', row.modele);
                          }}
                          title="Cliquez pour éditer"
                          style={{ borderBottom: '1px dashed var(--faint)' }}
                        >
                          {row.modele || <span style={{ color: 'var(--muted)' }}>—</span>}
                        </span>
                      )}
                    </td>

                    {/* Catégorie éditable */}
                    <td>
                      {editingCell?.rowId === row.id && editingCell.field === 'categorie' ? (
                        <input
                          autoFocus
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '90px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'categorie', row.categorie);
                          }}
                          title="Cliquez pour éditer"
                          style={{ borderBottom: '1px dashed var(--faint)' }}
                        >
                          {row.categorie || <span style={{ color: 'var(--muted)' }}>—</span>}
                        </span>
                      )}
                    </td>

                    {/* Combustible éditable */}
                    <td>
                      {editingCell?.rowId === row.id && editingCell.field === 'combustible' ? (
                        <input
                          autoFocus
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '80px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'combustible', row.combustible);
                          }}
                          title="Cliquez pour éditer"
                          style={{ borderBottom: '1px dashed var(--faint)' }}
                        >
                          {row.combustible || <span style={{ color: 'var(--muted)' }}>—</span>}
                        </span>
                      )}
                    </td>

                    {/* Prix indicatif éditable */}
                    <td className="mono">
                      {editingCell?.rowId === row.id && editingCell.field === 'prix_indicatif' ? (
                        <input
                          autoFocus
                          type="number"
                          step="0.01"
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '70px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'prix_indicatif', row.prix_indicatif);
                          }}
                          title="Cliquez pour éditer"
                          style={{ borderBottom: '1px dashed var(--faint)' }}
                        >
                          {row.prix_indicatif !== undefined && row.prix_indicatif !== null
                            ? `${Number(row.prix_indicatif).toFixed(2)} €`
                            : '—'}
                        </span>
                      )}
                    </td>

                    {/* Masse éditable */}
                    <td className="mono">
                      {editingCell?.rowId === row.id && editingCell.field === 'masse' ? (
                        <input
                          autoFocus
                          type="number"
                          step="0.1"
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '60px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'masse', row.masse);
                          }}
                          title="Cliquez pour éditer"
                          style={{ borderBottom: '1px dashed var(--faint)' }}
                        >
                          {row.masse !== undefined && row.masse !== null ? `${row.masse} kg` : '—'}
                        </span>
                      )}
                    </td>

                    {/* Rendement éditable */}
                    <td className="mono">
                      {editingCell?.rowId === row.id && editingCell.field === 'rendement' ? (
                        <input
                          autoFocus
                          type="number"
                          step="0.1"
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '60px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'rendement', row.rendement);
                          }}
                          title="Cliquez pour éditer"
                          style={{
                            borderBottom: '1px dashed var(--faint)',
                            color:
                              row.rendement && row.rendement < 25
                                ? 'var(--red)'
                                : 'inherit',
                          }}
                        >
                          {row.rendement !== undefined && row.rendement !== null
                            ? `${Number(row.rendement).toFixed(1)} %`
                            : '—'}
                        </span>
                      )}
                    </td>

                    {/* Économie combustible éditable */}
                    <td className="mono">
                      {editingCell?.rowId === row.id && editingCell.field === 'economie_combustible' ? (
                        <input
                          autoFocus
                          type="number"
                          step="0.1"
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '60px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'economie_combustible', row.economie_combustible);
                          }}
                          title="Cliquez pour éditer"
                          style={{
                            borderBottom: '1px dashed var(--faint)',
                            color:
                              row.economie_combustible && row.economie_combustible < 30
                                ? 'var(--orange)'
                                : 'inherit',
                          }}
                        >
                          {row.economie_combustible !== undefined && row.economie_combustible !== null
                            ? `${Number(row.economie_combustible).toFixed(1)} %`
                            : '—'}
                        </span>
                      )}
                    </td>

                    {/* Dimensions éditable */}
                    <td>
                      {editingCell?.rowId === row.id && editingCell.field === 'dimensions' ? (
                        <input
                          autoFocus
                          value={cellValue}
                          onChange={(e) => setCellValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(row);
                            if (e.key === 'Escape') cancelEdit();
                          }}
                          onBlur={() => commitEdit(row)}
                          style={{ width: '90px', padding: '3px 6px', fontSize: '11px' }}
                        />
                      ) : (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditing(row.id, 'dimensions', row.dimensions);
                          }}
                          title="Cliquez pour éditer"
                          style={{ borderBottom: '1px dashed var(--faint)' }}
                        >
                          {row.dimensions || <span style={{ color: 'var(--muted)' }}>—</span>}
                        </span>
                      )}
                    </td>

                    {/* Badge de conformité */}
                    <td>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      {row.motifs_non_conformite && row.motifs_non_conformite.length > 0 && (
                        <div
                          style={{
                            fontSize: '10px',
                            color: 'var(--muted)',
                            marginTop: '2px',
                            maxWidth: '180px',
                            lineHeight: 1.2,
                          }}
                        >
                          {row.motifs_non_conformite[0]}
                        </div>
                      )}
                    </td>

                    {/* Score de risque */}
                    <td className="mono" style={{ fontWeight: 600 }}>
                      <span
                        style={{
                          color:
                            (row.score_risque ?? 0) >= 50
                              ? 'var(--red)'
                              : (row.score_risque ?? 0) > 0
                              ? 'var(--orange)'
                              : 'var(--green)',
                        }}
                      >
                        {row.score_risque ?? 0}/100
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination inférieure */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '12px',
          fontSize: '12px',
          color: 'var(--muted)',
        }}
      >
        <span>
          Affichage de {sortedRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} à{' '}
          {Math.min(currentPage * pageSize, sortedRows.length)} sur {sortedRows.length} équipement(s)
        </span>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
              cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
              opacity: currentPage <= 1 ? 0.5 : 1,
            }}
          >
            Précédent
          </button>
          <span>
            Page {currentPage} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            style={{
              padding: '5px 10px',
              borderRadius: '6px',
              border: '1px solid var(--line)',
              background: 'var(--card-bg)',
              color: 'var(--ink)',
              cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
              opacity: currentPage >= totalPages ? 0.5 : 1,
            }}
          >
            Suivant
          </button>
        </div>
      </div>
    </div>
  );
}
