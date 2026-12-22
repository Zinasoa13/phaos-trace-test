import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore } from '../store/auth.store';
import { useNotificationsStore } from '../store/notifications.store';
import type { NotificationItem } from '../services/notifications.api';

const URL_SERVEUR = (
  import.meta.env.VITE_WS_URL || import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

/** Intervalle de resynchronisation quand le WebSocket est indisponible. */
const INTERVALLE_REPLI_MS = 60_000;
/** Délai avant reconnexion après un refus du serveur (jeton expiré…). */
const DELAI_RECONNEXION_MS = 5_000;

function estNotification(valeur: unknown): valeur is NotificationItem {
  return typeof valeur === 'object' && valeur !== null && 'id' in valeur && 'niveau' in valeur;
}

/**
 * Charge les notifications de l'utilisateur connecté et écoute le canal
 * `/notifications`. `toastsActifs` indique si une arrivée doit aussi
 * s'afficher en toast (désactivé quand le panneau est ouvert).
 */
export function useNotificationsRealtime(utilisateurId: string | null, toastsActifs: boolean): void {
  const toastsActifsRef = useRef(toastsActifs);
  useEffect(() => {
    toastsActifsRef.current = toastsActifs;
  }, [toastsActifs]);

  useEffect(() => {
    if (!utilisateurId) return undefined;
    const store = useNotificationsStore.getState();
    store.reinitialiser();
    void store.charger('toutes');

    let actif = true;
    let minuterieReconnexion: ReturnType<typeof setTimeout> | null = null;
    let socket: Socket | null = null;

    try {
      socket = io(`${URL_SERVEUR}/notifications`, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 2_000,
        reconnectionDelayMax: 15_000,
        // Fonction : le jeton le plus récent est relu à chaque (re)connexion.
        auth: (callback) => callback({ token: useAuthStore.getState().accessToken ?? '' }),
      });
    } catch {
      socket = null;
    }

    if (socket) {
      let dejaConnecte = false;
      socket.on('connect', () => {
        // Après une coupure, on rattrape ce qui a pu être manqué.
        if (dejaConnecte && actif) {
          void useNotificationsStore.getState().charger(undefined, true);
        }
        dejaConnecte = true;
      });
      socket.on('notification', (payload: unknown) => {
        if (!actif || !estNotification(payload)) return;
        useNotificationsStore.getState().recevoir(payload, toastsActifsRef.current);
      });
      socket.on('notifications_synchro', () => {
        if (actif) void useNotificationsStore.getState().charger(undefined, true);
      });
      socket.on('disconnect', (raison) => {
        // Le serveur a refusé la connexion (jeton expiré) : on réessaie plus tard
        // avec le jeton renouvelé par les appels HTTP.
        if (raison === 'io server disconnect' && actif) {
          minuterieReconnexion = setTimeout(() => socket?.connect(), DELAI_RECONNEXION_MS);
        }
      });
    }

    const repli = setInterval(() => {
      if (!actif || socket?.connected) return;
      void useNotificationsStore.getState().charger(undefined, true);
    }, INTERVALLE_REPLI_MS);

    return () => {
      actif = false;
      clearInterval(repli);
      if (minuterieReconnexion) clearTimeout(minuterieReconnexion);
      socket?.removeAllListeners();
      socket?.disconnect();
      useNotificationsStore.getState().reinitialiser();
    };
  }, [utilisateurId]);
}
