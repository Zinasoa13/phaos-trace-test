import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { AlerteAnomalie } from '../services/alertes.api';

export interface AlertesRealtimeState {
  alertesRouges: AlerteAnomalie[];
  connecte: boolean;
  derniereAlerte: AlerteAnomalie | null;
}

const URL_WEBSOCKET = import.meta.env.VITE_WS_URL || import.meta.env.VITE_API_URL;
const STATUTS_RESOLUS = new Set(['resolue', 'résolue', 'resolved', 'closed']);

function estAlerte(alerte: unknown): alerte is AlerteAnomalie {
  return typeof alerte === 'object' && alerte !== null && 'id' in alerte;
}

function mettreAJourAlertes(
  alertes: AlerteAnomalie[],
  alerte: AlerteAnomalie,
): AlerteAnomalie[] {
  if (STATUTS_RESOLUS.has(String(alerte.statut).toLowerCase())) {
    return alertes.filter((courante) => courante.id !== alerte.id);
  }

  const index = alertes.findIndex((courante) => courante.id === alerte.id);
  if (index < 0) return [alerte, ...alertes];
  return alertes.map((courante) => courante.id === alerte.id ? { ...courante, ...alerte } : courante);
}

/** Écoute les alertes critiques Socket.IO si une URL de serveur est configurée. */
export function useAlertesRealtime(): AlertesRealtimeState {
  const [alertesRouges, setAlertesRouges] = useState<AlerteAnomalie[]>([]);
  const [connecte, setConnecte] = useState(false);
  const [derniereAlerte, setDerniereAlerte] = useState<AlerteAnomalie | null>(null);

  useEffect(() => {
    if (!URL_WEBSOCKET) return undefined;

    let socket: Socket;
    try {
      const url = URL_WEBSOCKET.replace(/\/+$/, '');
      socket = io(`${url}/alertes`, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        timeout: 5000,
      });
    } catch {
      // La page reste utilisable si le client WebSocket ne peut pas être créé.
      return undefined;
    }

    let actif = true;
    const recevoirAlerteCritique = (payload: unknown) => {
      if (!actif) return;
      if (!estAlerte(payload)) return;
      setAlertesRouges((courantes) => mettreAJourAlertes(courantes, payload));
      setDerniereAlerte(payload);
    };
    const recevoirMiseAJour = (payload: unknown) => {
      if (!actif) return;
      if (!estAlerte(payload)) return;
      setAlertesRouges((courantes) => mettreAJourAlertes(courantes, payload));
      setDerniereAlerte(payload);
    };

    const marquerConnecte = () => { if (actif) setConnecte(true); };
    const marquerDeconnecte = () => { if (actif) setConnecte(false); };
    socket.on('connect', marquerConnecte);
    socket.on('disconnect', marquerDeconnecte);
    socket.on('connect_error', marquerDeconnecte);
    socket.on('alerte_critique', recevoirAlerteCritique);
    socket.on('alerte_mise_a_jour', recevoirMiseAJour);

    return () => {
      actif = false;
      socket.off('connect', marquerConnecte);
      socket.off('disconnect', marquerDeconnecte);
      socket.off('connect_error', marquerDeconnecte);
      socket.off('alerte_critique', recevoirAlerteCritique);
      socket.off('alerte_mise_a_jour', recevoirMiseAJour);
      socket.disconnect();
    };
  }, []);

  return { alertesRouges, connecte, derniereAlerte };
}

export default useAlertesRealtime;
