import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CircleCheck,
  Inbox,
  Info,
  OctagonAlert,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { useNotificationsStore } from '../../store/notifications.store';
import { useRafraichissementStore } from '../../store/rafraichissement.store';
import { useNotificationsRealtime } from '../../hooks/useNotificationsRealtime';
import type {
  FiltreNotifications,
  NiveauNotification,
  NotificationItem,
} from '../../services/notifications.api';
import './notifications.css';

const ICONES: Record<NiveauNotification, (taille: number) => ReactNode> = {
  critique: (t) => <OctagonAlert size={t} aria-hidden />,
  importante: (t) => <TriangleAlert size={t} aria-hidden />,
  info: (t) => <Info size={t} aria-hidden />,
  succes: (t) => <CircleCheck size={t} aria-hidden />,
};

const LIBELLES_NIVEAU: Record<NiveauNotification, string> = {
  critique: 'Critique',
  importante: 'Important',
  info: 'Information',
  succes: 'Succès',
};

const FILTRES: { id: FiltreNotifications; libelle: string }[] = [
  { id: 'toutes', libelle: 'Toutes' },
  { id: 'non_lues', libelle: 'Non lues' },
  { id: 'lues', libelle: 'Lues' },
];

function tempsRelatif(dateIso: string): string {
  const ecart = Date.now() - new Date(dateIso).getTime();
  const minutes = Math.round(ecart / 60_000);
  if (minutes < 1) return "À l'instant";
  if (minutes < 60) return `Il y a ${minutes} min`;
  const heures = Math.round(minutes / 60);
  if (heures < 24) return `Il y a ${heures} h`;
  const jours = Math.round(heures / 24);
  if (jours === 1) return 'Hier';
  if (jours < 7) return `Il y a ${jours} jours`;
  return new Date(dateIso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

type EtatPanneau = 'ferme' | 'ouvert' | 'fermeture';

// ─── Toast ──────────────────────────────────────────────────────────────────

function NotificationToast({
  notification,
  onOuvrir,
}: {
  notification: NotificationItem;
  onOuvrir: (n: NotificationItem) => void;
}) {
  const retirerToast = useNotificationsStore((s) => s.retirerToast);
  const [sortie, setSortie] = useState(false);

  return (
    <div
      className={`ntf-toast-wrap${sortie ? ' is-leaving' : ''}`}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && sortie) retirerToast(notification.id);
      }}
    >
      <div className={`ntf-toast niveau-${notification.niveau}`} role="status">
        <button type="button" className="ntf-toast__corps" onClick={() => onOuvrir(notification)}>
          <span className="ntf-toast__icone">{ICONES[notification.niveau](16)}</span>
          <span className="ntf-toast__texte">
            <strong>{notification.titre}</strong>
            <span>{notification.message}</span>
          </span>
        </button>
        <button
          type="button"
          className="ntf-toast__fermer"
          aria-label="Masquer la notification"
          onClick={() => setSortie(true)}
        >
          <X size={14} aria-hidden />
        </button>
        <span
          className="ntf-toast__progression"
          onAnimationEnd={(e) => {
            e.stopPropagation();
            setSortie(true);
          }}
        />
      </div>
    </div>
  );
}

// ─── Élément de liste ───────────────────────────────────────────────────────

function NotificationLigne({
  notification,
  index,
  nouvelle,
  onOuvrir,
}: {
  notification: NotificationItem;
  index: number;
  nouvelle: boolean;
  onOuvrir: (n: NotificationItem) => void;
}) {
  const nonLue = !notification.lue_le;
  return (
    <li
      className={`ntf-item niveau-${notification.niveau}${nonLue ? ' is-unread' : ''}${nouvelle ? ' is-new' : ''}`}
      style={{ '--i': Math.min(index, 10) } as CSSProperties}
    >
      <button type="button" className="ntf-item__btn" onClick={() => onOuvrir(notification)}>
        <span className="ntf-item__icone" title={LIBELLES_NIVEAU[notification.niveau]}>
          {ICONES[notification.niveau](16)}
        </span>
        <span className="ntf-item__texte">
          <span className="ntf-item__titre">
            {notification.titre}
            {nonLue && <span className="ntf-item__point" aria-label="Non lue" />}
          </span>
          <span className="ntf-item__message">{notification.message}</span>
          <time className="ntf-item__date" dateTime={notification.date_creation}>
            {tempsRelatif(notification.date_creation)}
          </time>
        </span>
      </button>
    </li>
  );
}

// ─── Centre de notifications ────────────────────────────────────────────────

/**
 * Cloche flottante (bas droite) + panneau ancré + toasts éphémères.
 * Monté une seule fois pour les trois espaces (Superadmin, Entreprise, Ministère).
 */
export default function NotificationCenter() {
  const navigate = useNavigate();
  const location = useLocation();
  const utilisateurId = useAuthStore((s) => s.user?.id ?? null);

  const notifications = useNotificationsStore((s) => s.notifications);
  const nonLues = useNotificationsStore((s) => s.nonLues);
  const filtre = useNotificationsStore((s) => s.filtre);
  const chargement = useNotificationsStore((s) => s.chargement);
  const erreur = useNotificationsStore((s) => s.erreur);
  const toasts = useNotificationsStore((s) => s.toasts);
  const sonnerie = useNotificationsStore((s) => s.sonnerie);
  const dernierNiveau = useNotificationsStore((s) => s.dernierNiveau);
  const nouvelles = useNotificationsStore((s) => s.nouvelles);
  const charger = useNotificationsStore((s) => s.charger);
  const marquerLue = useNotificationsStore((s) => s.marquerLue);
  const marquerToutesLues = useNotificationsStore((s) => s.marquerToutesLues);
  const toutEffacer = useNotificationsStore((s) => s.toutEffacer);

  const [etat, setEtat] = useState<EtatPanneau>('ferme');
  const ouvert = etat === 'ouvert';
  const boutonRef = useRef<HTMLButtonElement>(null);
  const panneauRef = useRef<HTMLDivElement>(null);

  useNotificationsRealtime(utilisateurId, etat === 'ferme');

  const fermer = useCallback((rendreFocus = false) => {
    setEtat((courant) => (courant === 'ouvert' ? 'fermeture' : courant));
    if (rendreFocus) boutonRef.current?.focus();
  }, []);

  const basculer = () => {
    if (etat === 'ouvert') {
      fermer();
      return;
    }
    setEtat('ouvert');
    useNotificationsStore.setState({ toasts: [] });
    void charger(filtre, notifications.length > 0);
  };

  // Fermeture au clic extérieur et à la touche Échap.
  useEffect(() => {
    if (!ouvert) return undefined;
    const surClic = (e: MouseEvent) => {
      const cible = e.target as Node;
      if (panneauRef.current?.contains(cible) || boutonRef.current?.contains(cible)) return;
      fermer();
    };
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fermer(true);
    };
    document.addEventListener('mousedown', surClic);
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('mousedown', surClic);
      document.removeEventListener('keydown', surTouche);
    };
  }, [ouvert, fermer]);

  useEffect(() => {
    if (ouvert) panneauRef.current?.focus();
  }, [ouvert]);

  const ouvrirNotification = (notification: NotificationItem) => {
    void marquerLue(notification.id);
    useNotificationsStore.getState().retirerToast(notification.id);
    if (notification.lien) {
      fermer();
      // Déjà sur la page visée : la navigation seule ne recharge rien, on
      // force donc l'actualisation pour afficher le mouvement notifié.
      const cible = new URL(notification.lien, window.location.origin);
      if (cible.pathname === location.pathname) {
        useRafraichissementStore.getState().rafraichirPage();
      }
      navigate(notification.lien);
    }
  };

  const indexFiltre = FILTRES.findIndex((f) => f.id === filtre);
  const badge = nonLues > 99 ? '99+' : String(nonLues);

  return (
    <div className="ntf-root">
      {etat === 'ferme' && toasts.length > 0 && (
        <div className="ntf-toasts" aria-live="polite">
          {toasts.map((t) => (
            <NotificationToast key={t.id} notification={t} onOuvrir={ouvrirNotification} />
          ))}
        </div>
      )}

      {etat !== 'ferme' && (
        <div
          ref={panneauRef}
          className={`ntf-panel${etat === 'fermeture' ? ' is-closing' : ''}`}
          role="dialog"
          aria-label="Notifications"
          tabIndex={-1}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && etat === 'fermeture') setEtat('ferme');
          }}
        >
          <header className="ntf-panel__head">
            <div className="ntf-panel__titre">
              <h2>Notifications</h2>
              {nonLues > 0 && <span className="ntf-panel__compte">{nonLues} non lue{nonLues > 1 ? 's' : ''}</span>}
            </div>
            <div className="ntf-panel__actions">
              <button
                type="button"
                className="ntf-icon-btn"
                onClick={() => void marquerToutesLues()}
                disabled={nonLues === 0}
                title="Tout marquer comme lu"
                aria-label="Tout marquer comme lu"
              >
                <CheckCheck size={16} aria-hidden />
              </button>
              <button
                type="button"
                className="ntf-icon-btn ntf-icon-btn--danger"
                onClick={() => void toutEffacer()}
                disabled={notifications.length === 0 && nonLues === 0}
                title="Effacer toutes les notifications"
                aria-label="Effacer toutes les notifications"
              >
                <Trash2 size={16} aria-hidden />
              </button>
            </div>
          </header>

          <div className="ntf-filtres" role="tablist" style={{ '--idx': indexFiltre } as CSSProperties}>
            <span className="ntf-filtres__indicateur" aria-hidden />
            {FILTRES.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filtre === f.id}
                className={filtre === f.id ? 'is-active' : ''}
                onClick={() => filtre !== f.id && void charger(f.id)}
              >
                {f.libelle}
              </button>
            ))}
          </div>

          <div className="ntf-panel__corps">
            {erreur && <p className="ntf-erreur">{erreur}</p>}
            {chargement && notifications.length === 0 ? (
              <ul className="ntf-liste" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="ntf-squelette" />
                ))}
              </ul>
            ) : notifications.length === 0 ? (
              <div className="ntf-vide">
                <span className="ntf-vide__icone"><Inbox size={26} aria-hidden /></span>
                <p>
                  {filtre === 'non_lues'
                    ? 'Aucune notification non lue.'
                    : filtre === 'lues'
                      ? 'Aucune notification lue.'
                      : 'Vous êtes à jour.'}
                </p>
              </div>
            ) : (
              <ul className={`ntf-liste${chargement ? ' is-loading' : ''}`} key={filtre}>
                {notifications.map((n, i) => (
                  <NotificationLigne
                    key={n.id}
                    notification={n}
                    index={i}
                    nouvelle={Boolean(nouvelles[n.id]) && !n.lue_le}
                    onOuvrir={ouvrirNotification}
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <button
        ref={boutonRef}
        type="button"
        className={`ntf-fab${ouvert ? ' is-open' : ''}`}
        onClick={basculer}
        aria-label={nonLues > 0 ? `Notifications, ${nonLues} non lues` : 'Notifications'}
        aria-expanded={ouvert}
        aria-haspopup="dialog"
      >
        {sonnerie > 0 && (
          <span key={`onde-${sonnerie}`} className={`ntf-fab__onde niveau-${dernierNiveau ?? 'info'}`} aria-hidden />
        )}
        <span key={`cloche-${sonnerie}`} className={`ntf-fab__cloche${sonnerie > 0 ? ' is-ringing' : ''}`}>
          <Bell size={22} aria-hidden />
        </span>
        {nonLues > 0 && (
          <span key={`badge-${nonLues}`} className="ntf-fab__badge" aria-hidden>
            {badge}
          </span>
        )}
      </button>
    </div>
  );
}
