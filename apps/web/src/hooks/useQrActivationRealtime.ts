import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export function useQrActivationRealtime(onActivated: () => void): void {
  useEffect(() => {
    let socket: Socket | null = null;
    try {
      socket = io(`${API_BASE}/alertes`, {
        transports: ['websocket', 'polling'],
      });
      socket.on('qr_active', () => {
        onActivated();
      });
    } catch {
      // Connexion WebSocket optionnelle
    }

    return () => {
      socket?.disconnect();
    };
  }, [onActivated]);
}
