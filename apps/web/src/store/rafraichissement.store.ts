import { create } from 'zustand';

interface RafraichissementState {
  /**
   * Clé des routes de l'application : l'incrémenter remonte la page courante,
   * qui recharge alors ses données comme à une première ouverture.
   */
  cle: number;
  rafraichirPage: () => void;
}

/**
 * Force l'actualisation de la page affichée, par exemple quand l'utilisateur
 * ouvre une notification qui pointe vers la page où il se trouve déjà
 * (une navigation vers la même URL ne recharge rien d'elle-même).
 */
export const useRafraichissementStore = create<RafraichissementState>((set) => ({
  cle: 0,
  rafraichirPage: () => set((etat) => ({ cle: etat.cle + 1 })),
}));
