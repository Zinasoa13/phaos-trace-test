import React, { useState } from 'react';
import { useAlertesRealtime } from '../../hooks/useAlertesRealtime';
import { qrcodesApi } from '../../services/qrcodes.api';

export interface AlertesCritiquesPanelProps {
  onVoirProduit?: (numeroSerie: string) => void;
  onRegenerer?: (alerteId: string) => void | Promise<void>;
}

export const AlertesCritiquesPanel: React.FC<AlertesCritiquesPanelProps> = ({
  onVoirProduit,
  onRegenerer,
}) => {
  const { alertesRouges, connecte } = useAlertesRealtime();
  const [enCoursId, setEnCoursId] = useState<string | null>(null);
  const [erreurLocale, setErreurLocale] = useState<string | null>(null);

  const extraireNumeroSerie = (alerte: any): string => {
    return (
      alerte?.metadata?.numero_serie ||
      alerte?.numero_serie ||
      alerte?.produit?.numero_serie ||
      ''
    );
  };

  const extraireQrId = (alerte: any): string | undefined => {
    return (
      alerte?.metadata?.code_qr_id ||
      alerte?.metadata?.qr_id ||
      alerte?.code_qr_id ||
      undefined
    );
  };

  const extraireProduitId = (alerte: any): string | undefined => {
    return (
      alerte?.metadata?.produit_id ||
      alerte?.produit_id ||
      alerte?.produit?.id ||
      undefined
    );
  };

  const handleActionRegenerer = async (alerte: any) => {
    const id = String(alerte?.id ?? '');
    const qrId = extraireQrId(alerte);
    const produitId = extraireProduitId(alerte);

    try {
      setErreurLocale(null);
      setEnCoursId(id);

      if (qrId) {
        await qrcodesApi.regenerer(qrId, produitId);
      }

      if (onRegenerer) {
        await onRegenerer(id);
      }
    } catch (err: any) {
      setErreurLocale(
        err?.message || 'Impossible de régénérer le QR code associé à cette alerte.',
      );
    } finally {
      setEnCoursId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          Flux d’alertes critiques :{' '}
          <strong className={connecte ? 'text-emerald-700' : 'text-amber-700'}>
            {connecte ? 'connecté' : 'en attente de reconnexion'}
          </strong>
        </span>
        <span>{alertesRouges.length} alerte(s) rouge(s)</span>
      </div>

      {erreurLocale && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          {erreurLocale}
        </div>
      )}

      {alertesRouges.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-center text-xs text-gray-500">
          Aucune alerte critique active pour le moment.
        </div>
      ) : (
        <div className="divide-y divide-red-100 rounded-lg border border-red-200 bg-white">
          {alertesRouges.map((alerte: any, index: number) => {
            const id = String(alerte?.id ?? `alerte_${index}`);
            const serie = extraireNumeroSerie(alerte);
            const qrId = extraireQrId(alerte);
            const estEnCours = enCoursId === id;

            return (
              <div
                key={id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 hover:bg-red-50/40 transition"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                      {alerte?.type_anomalie || 'ALERTE CRITIQUE'}
                    </span>
                    {serie && (
                      <span className="font-mono text-xs font-semibold text-gray-800">
                        Série : {serie}
                      </span>
                    )}
                    {alerte?.date_creation && (
                      <span className="text-[11px] text-gray-400">
                        {new Date(alerte.date_creation).toLocaleString('fr-FR')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-700">
                    {alerte?.description || 'Anomalie critique détectée sur un QR code ou un lot.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {serie && onVoirProduit && (
                    <button
                      type="button"
                      onClick={() => onVoirProduit(serie)}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition"
                    >
                      Localiser
                    </button>
                  )}

                  {(qrId || onRegenerer) && (
                    <button
                      type="button"
                      disabled={estEnCours}
                      onClick={() => void handleActionRegenerer(alerte)}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition"
                    >
                      {estEnCours ? 'Régénération...' : 'Régénérer QR'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AlertesCritiquesPanel;