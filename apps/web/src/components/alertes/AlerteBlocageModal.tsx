/**
 * Modale d'alerte visuelle rouge en cas de blocage de QR code (Tâche 4.5).
 * Liste les références / numéros de série incriminés et permet la régénération ciblée.
 */
import React from 'react';
import type { QrActivationItem } from '../../services/qrcodes.api';
import Modal from '../ui/Modal';

interface AlerteBlocageModalProps {
  ouvert: boolean;
  elementsBloques: QrActivationItem[];
  motifGlobal?: string;
  enCoursRegenerationId?: string | null;
  onRegenerer: (item: QrActivationItem) => void;
  onFermer: () => void;
}

export const AlerteBlocageModal: React.FC<AlerteBlocageModalProps> = ({
  ouvert,
  elementsBloques,
  motifGlobal,
  enCoursRegenerationId,
  onRegenerer,
  onFermer,
}) => {
  if (!ouvert || elementsBloques.length === 0) {
    return null;
  }

  return (
    <Modal title="Alerte critique — QR code(s) bloqué(s)" onClose={onFermer} size="wide" className="border-red-500">
      <div className="overflow-hidden">
        {/* Bandeau supérieur rouge */}
        <div className="flex items-center justify-between bg-red-600 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-red-800 text-lg font-bold">
              !
            </span>
            <div>
              <h3 className="text-base font-bold uppercase tracking-wide">Activation suspendue</h3>
              <p className="text-xs text-red-100">
                {motifGlobal ||
                  'Un doublon ou une anomalie critique a été détecté. L’activation en masse est suspendue pour les éléments concernés.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onFermer}
            className="rounded-lg bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 transition"
          >
            Fermer
          </button>
        </div>

        {/* Liste des références incriminées */}
        <div className="max-h-80 overflow-y-auto p-5 space-y-3 bg-red-50/40">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-800">
            Références et numéros de série bloqués ({elementsBloques.length})
          </p>

          <div className="divide-y divide-red-100 rounded-lg border border-red-200 bg-white">
            {elementsBloques.map((item) => {
              const estEnRegeneration = enCoursRegenerationId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-red-900 bg-red-100 px-2 py-0.5 rounded">
                        {item.numero_serie}
                      </span>
                      <span className="font-mono text-xs text-gray-500">
                        QR: {item.code}
                      </span>
                      {item.reference_lot && (
                        <span className="text-xs text-gray-600 bg-gray-100 px-2 py-0.5 rounded">
                          Lot: {item.reference_lot}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-red-700">
                      {item.motif_blocage ||
                        'Conflit d’unicité / doublon détecté lors du contrôle d’intégrité.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={estEnRegeneration}
                    onClick={() => onRegenerer(item)}
                    className="shrink-0 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition"
                  >
                    {estEnRegeneration
                      ? 'Régénération...'
                      : 'Régénérer le QR code'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pied de modale */}
        <div className="flex items-center justify-end gap-2 border-t border-red-100 bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onFermer}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
          >
            Compris
          </button>
        </div>
      </div>
    </Modal>
  );
};
