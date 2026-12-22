import { create } from 'zustand';
import {
  notificationsApi,
  type FiltreNotifications,
  type NiveauNotification,
  type NotificationItem,
} from '../services/notifications.api';

/** Nombre maximal de toasts affichés en même temps. */
const TOASTS_MAX = 3;

interface NotificationsState {
  notifications: NotificationItem[];
  nonLues: number;
  filtre: FiltreNotifications;
  chargement: boolean;
  erreur: string | null;
  toasts: NotificationItem[];
  /** S'incrémente à chaque arrivée : sert de clé pour rejouer l'animation de la cloche. */
  sonnerie: number;
  dernierNiveau: NiveauNotification | null;
  /** Identifiants arrivés pendant la session, mis en évidence dans la liste. */
  nouvelles: Record<string, true>;

  charger: (filtre?: FiltreNotifications, silencieux?: boolean) => Promise<void>;
  recevoir: (notification: NotificationItem, afficherToast: boolean) => void;
  marquerLue: (id: string) => Promise<void>;
  marquerToutesLues: () => Promise<void>;
  toutEffacer: () => Promise<void>;
  retirerToast: (id: string) => void;
  reinitialiser: () => void;
}

const ETAT_INITIAL = {
  notifications: [] as NotificationItem[],
  nonLues: 0,
  filtre: 'toutes' as FiltreNotifications,
  chargement: false,
  erreur: null as string | null,
  toasts: [] as NotificationItem[],
  sonnerie: 0,
  dernierNiveau: null as NiveauNotification | null,
  nouvelles: {} as Record<string, true>,
};

const messageErreur = (erreur: unknown) =>
  erreur instanceof Error ? erreur.message : 'Notifications indisponibles.';

/** Numéro de la dernière requête de liste, pour ignorer les réponses périmées. */
let requeteCourante = 0;

export const useNotificationsStore = create<NotificationsState>((set, get) => ({
  ...ETAT_INITIAL,

  async charger(filtre = get().filtre, silencieux = false) {
    const numero = ++requeteCourante;
    set({ filtre, ...(silencieux ? {} : { chargement: true }), erreur: null });
    try {
      const { notifications, non_lues } = await notificationsApi.lister(filtre);
      if (numero !== requeteCourante) return;
      set({ notifications, nonLues: non_lues, chargement: false });
    } catch (erreur) {
      if (numero !== requeteCourante) return;
      set({ chargement: false, erreur: messageErreur(erreur) });
    }
  },

  recevoir(notification, afficherToast) {
    set((etat) => {
      if (etat.notifications.some((n) => n.id === notification.id)) return etat;
      const visibleDansFiltre = etat.filtre !== 'lues';
      return {
        notifications: visibleDansFiltre ? [notification, ...etat.notifications] : etat.notifications,
        nonLues: etat.nonLues + 1,
        sonnerie: etat.sonnerie + 1,
        dernierNiveau: notification.niveau,
        nouvelles: { ...etat.nouvelles, [notification.id]: true },
        toasts: afficherToast
          ? [notification, ...etat.toasts.filter((t) => t.id !== notification.id)].slice(0, TOASTS_MAX)
          : etat.toasts,
      };
    });
  },

  async marquerLue(id) {
    const cible = get().notifications.find((n) => n.id === id);
    if (!cible || cible.lue_le) return;
    const maintenant = new Date().toISOString();
    set((etat) => ({
      notifications:
        etat.filtre === 'non_lues'
          ? etat.notifications.filter((n) => n.id !== id)
          : etat.notifications.map((n) => (n.id === id ? { ...n, lue_le: maintenant } : n)),
      nonLues: Math.max(0, etat.nonLues - 1),
    }));
    try {
      await notificationsApi.marquerLue(id);
    } catch {
      void get().charger(get().filtre, true);
    }
  },

  async marquerToutesLues() {
    if (get().nonLues === 0) return;
    const maintenant = new Date().toISOString();
    set((etat) => ({
      notifications:
        etat.filtre === 'non_lues'
          ? []
          : etat.notifications.map((n) => (n.lue_le ? n : { ...n, lue_le: maintenant })),
      nonLues: 0,
    }));
    try {
      await notificationsApi.marquerToutesLues();
    } catch {
      void get().charger(get().filtre, true);
    }
  },

  async toutEffacer() {
    const precedent = { notifications: get().notifications, nonLues: get().nonLues };
    set({ notifications: [], nonLues: 0, toasts: [], nouvelles: {} });
    try {
      await notificationsApi.toutEffacer();
    } catch (erreur) {
      set({ ...precedent, erreur: messageErreur(erreur) });
    }
  },

  retirerToast(id) {
    set((etat) => ({ toasts: etat.toasts.filter((t) => t.id !== id) }));
  },

  reinitialiser() {
    requeteCourante++;
    set({ ...ETAT_INITIAL });
  },
}));
