/**
 * Composant de sélection des lots / QR codes en attente d'activation
 * avec régénération unitaire et badges de statut (Tâche 4.5).
 */
import React, { useMemo } from 'react';
import type { QrActivationItem } from '../services/qrcodes.api';

const estSelectionnable = (item: QrActivationItem): boolean =>
  !item.statut_conformite?.startsWith('non_conforme') &&
  (item.statut === 'non-attribue' ||
    (item.statut === 'active' && item.statut_stock === 'en_attente'));

interface ActivationLotTableProps {
  items: QrActivationItem[];
  selectedIds: string[];
  enCoursRegenerationId?: string | null;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: (idsSelectionnables: string[]) => void;
  onRegenerer: (item: QrActivationItem) => void;
}

export const ActivationLotTable: React.FC<ActivationLotTableProps> = ({
  items,
  selectedIds,
  enCoursRegenerationId,
  onToggleSelect,
  onToggleSelectAll,
  onRegenerer,
}) => {
  const selectionnables = useMemo(
    () =>
      items
        .filter(estSelectionnable)
        .map((item) => item.id),
    [items],
  );

  const toutSelectionne =
    selectionnables.length > 0 &&
    selectionnables.every((id) => selectedIds.includes(id));

  const renderBadgeStatut = (item: QrActivationItem) => {
    if (item.statut_conformite?.startsWith('non_conforme')) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800 border border-red-200">
          Produit non conforme
        </span>
      );
    }

    if (item.statut === 'active' && item.statut_stock === 'en_stock') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 border border-emerald-200">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          Activé - En stock
        </span>
      );
    }

    if (item.statut === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          QR activé — stock à régulariser
        </span>
      );
    }

    if (item.statut === 'bloque') {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800 border border-red-200">
          <span className="h-2 w-2 rounded-full bg-red-600" />
          Bloqué (Anomalie)
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        En attente d’activation
      </span>
    );
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        Aucun QR code trouvé.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
        <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wider text-gray-600">
          <tr>
            <th className="w-10 px-4 py-3">
              <input
                type="checkbox"
                checked={toutSelectionne}
                disabled={selectionnables.length === 0}
                onChange={() => onToggleSelectAll(selectionnables)}
                aria-label="Sélectionner tous les QR codes éligibles"
                className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
            </th>
            <th className="px-4 py-3">Numéro de série</th>
            <th className="px-4 py-3">Code QR</th>
            <th className="px-4 py-3">Lot</th>
            <th className="px-4 py-3">Modèle</th>
            <th className="px-4 py-3">Statut</th>
            <th className="px-4 py-3 text-right">Action corrective</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-gray-100 bg-white">
          {items.map((item) => {
            const estBloque = item.statut === 'bloque';
            const estEligible = estSelectionnable(item);
            const estCoche = selectedIds.includes(item.id);
            const enCoursRegen = enCoursRegenerationId === item.id;

            return (
              <tr
                key={item.id}
                className={
                  estBloque
                    ? 'bg-red-50/60 hover:bg-red-50 transition'
                    : 'hover:bg-gray-50 transition'
                }
              >
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={estCoche}
                    disabled={!estEligible}
                    onChange={() => onToggleSelect(item.id)}
                    aria-label={`Sélectionner ${item.numero_serie}`}
                    className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  />
                </td>

                <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-900">
                  {item.numero_serie}
                </td>

                <td className="px-4 py-3 font-mono text-xs text-gray-600">
                  {item.code}
                </td>

                <td className="px-4 py-3 text-xs text-gray-700">
                  {item.reference_lot || item.lot_id || '—'}
                </td>

                <td className="px-4 py-3 text-xs text-gray-700">
                  {item.modele || '—'}
                </td>

                <td className="px-4 py-3">{renderBadgeStatut(item)}</td>

                <td className="px-4 py-3 text-right">
                  {estBloque ? (
                    <button
                      type="button"
                      disabled={enCoursRegen}
                      onClick={() => onRegenerer(item)}
                      className="inline-flex items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition"
                    >
                      {enCoursRegen
                        ? 'Régénération...'
                        : 'Régénérer le QR code'}
                    </button>
                  ) : (
                    <span className="text-xs text-gray-400">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};