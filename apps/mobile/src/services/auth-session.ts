/**
 * Pont d'injection découplé entre le client HTTP et le store d'authentification.
 *
 * Avant ce pont, la chaîne d'importation était cyclique :
 *   api-client.ts -> auth.store.ts -> auth.service.ts -> api-client.ts
 * ce qui pouvait exposer `useAuthStore` comme `undefined` au démarrage.
 *
 * Désormais :
 *   - api-client.ts ne dépend que de ce module (feuille sans import interne) ;
 *   - auth.store.ts enregistre ses callbacks à l'initialisation.
 */
export interface AuthSessionBridge {
  /** Réinitialise l'état Zustand après expiration / suppression de la session. */
  resetSession: () => void;
  /** Synchronise le store lorsqu'un access token a été renouvelé. */
  setRenewedToken: (accessToken: string) => void;
  /** Remonte un blocage d'abonnement (403 SUBSCRIPTION_EXPIRED). */
  notifySubscriptionBlocked: (message?: string) => void;
}

let bridge: AuthSessionBridge | null = null;

export function registerAuthSessionBridge(next: AuthSessionBridge | null): void {
  bridge = next;
}

export function getAuthSessionBridge(): AuthSessionBridge | null {
  return bridge;
}
