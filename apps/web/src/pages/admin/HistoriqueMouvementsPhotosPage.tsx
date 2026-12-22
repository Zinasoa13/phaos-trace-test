import { useEffect, useMemo, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { Download, Eye, FileText, Trash2 } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import TablePagination from '../../components/ui/TablePagination';
import { useAuthStore } from '../../store/auth.store';
import {
  LIBELLES_BENEFICIAIRE,
  LIBELLES_TYPE_MOUVEMENT,
  listerPhotosMouvements,
  obtenirFichierPhoto,
  obtenirOptionsFiltresPhotos,
  supprimerPhoto,
  telechargerPhoto,
  type FiltresPhotos,
  type OptionsFiltresPhotos,
  type PagePhotos,
  type PhotoMouvement,
  type TypeMouvementPhoto,
} from '../../services/mouvementsPhotos.api';

const LIMITE = 25;
/** Resynchronisation de secours si le WebSocket est indisponible. */
const INTERVALLE_REPLI_MS = 60_000;
const URL_SERVEUR = (
  import.meta.env.VITE_WS_URL || import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

const COULEURS_TYPE: Record<TypeMouvementPhoto, { fond: string; texte: string }> = {
  DISTRIBUTION_GRATUITE: { fond: 'rgba(59,130,246,0.14)', texte: '#2563eb' },
  DISTRIBUTION_SUBVENTIONNEE: { fond: 'rgba(99,102,241,0.16)', texte: '#4f46e5' },
  VENTE_REVENDEUR: { fond: 'rgba(168,85,247,0.15)', texte: '#9333ea' },
  VENTE_MENAGE_AGENT: { fond: 'rgba(34,197,94,0.15)', texte: '#16a34a' },
  VENTE_MENAGE_REVENDEUR: { fond: 'rgba(20,184,166,0.15)', texte: '#0d9488' },
  RETOUR: { fond: 'rgba(245,158,11,0.16)', texte: '#d97706' },
  REBUT: { fond: 'rgba(239,68,68,0.15)', texte: '#dc2626' },
};

const FILTRES_VIDES: FiltresPhotos = {
  mois: '',
  region: '',
  type_mouvement: '',
  nature: '',
  beneficiaire_type: '',
  beneficiaire: '',
  entreprise_id: '',
  ministere_id: '',
};

function libelleMois(mois: string): string {
  const [annee, numero] = mois.split('-').map(Number);
  if (!annee || !numero) return mois;
  const texte = new Date(annee, numero - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

function formaterDate(valeur: string | null): string {
  if (!valeur) return '—';
  const date = new Date(valeur);
  return Number.isNaN(date.getTime())
    ? valeur
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function estPdf(photo: PhotoMouvement): boolean {
  return photo.type_mime.toLowerCase().includes('pdf');
}

function libellePiece(photo: PhotoMouvement): string {
  return photo.nature === 'FACTURE' ? 'Facture de paiement' : 'Photo';
}

function estDistribution(photo: PhotoMouvement): boolean {
  return photo.type_mouvement.startsWith('DISTRIBUTION');
}

function BadgeType({ type }: { type: TypeMouvementPhoto }) {
  const couleur = COULEURS_TYPE[type] ?? { fond: 'rgba(148,163,184,0.15)', texte: '#64748b' };
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 10px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        whiteSpace: 'nowrap',
        background: couleur.fond,
        color: couleur.texte,
      }}
    >
      {LIBELLES_TYPE_MOUVEMENT[type] ?? type}
    </span>
  );
}

/** Image chargée via une requête authentifiée (les fichiers ne sont pas publics). */
function ImagePhoto({ photo, taille, onClick }: { photo: PhotoMouvement; taille: number | 'max'; onClick?: () => void }) {
  const [etat, setEtat] = useState<{ id: string; url: string | null; erreur: boolean }>({
    id: '',
    url: null,
    erreur: false,
  });

  useEffect(() => {
    let actif = true;
    let url: string | null = null;
    obtenirFichierPhoto(photo.id)
      .then((blob) => {
        if (!actif) return;
        url = URL.createObjectURL(blob);
        setEtat({ id: photo.id, url, erreur: false });
      })
      .catch(() => {
        if (actif) setEtat({ id: photo.id, url: null, erreur: true });
      });
    return () => {
      actif = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [photo.id]);

  const courant = etat.id === photo.id ? etat : null;
  const dimensions =
    taille === 'max'
      ? { maxWidth: '100%', maxHeight: '65vh' }
      : { width: taille, height: taille, objectFit: 'cover' as const };

  if (courant?.url && estPdf(photo)) {
    if (taille === 'max') {
      return (
        <iframe
          src={courant.url}
          title={`${libellePiece(photo)} — ${LIBELLES_TYPE_MOUVEMENT[photo.type_mouvement] ?? photo.type_mouvement}`}
          style={{ width: '100%', height: '65vh', border: '1px solid var(--line)', borderRadius: 8 }}
        />
      );
    }
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Aperçu : ${libellePiece(photo)} (PDF)`}
        style={{
          width: taille,
          height: taille,
          borderRadius: 8,
          border: '1px solid var(--line)',
          background: 'var(--card-bg)',
          color: '#dc2626',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          cursor: 'zoom-in',
          fontSize: 10,
          fontWeight: 700,
        }}
      >
        <FileText size={22} aria-hidden="true" />
        PDF
      </button>
    );
  }
  if (courant?.url) {
    return (
      <img
        src={courant.url}
        alt={`${libellePiece(photo)} — ${LIBELLES_TYPE_MOUVEMENT[photo.type_mouvement] ?? photo.type_mouvement}`}
        onClick={onClick}
        style={{ ...dimensions, borderRadius: 8, display: 'block', cursor: onClick ? 'zoom-in' : undefined }}
      />
    );
  }
  return (
    <div
      className="cell-secondary"
      style={{
        width: taille === 'max' ? 320 : taille,
        height: taille === 'max' ? 240 : taille,
        borderRadius: 8,
        border: '1px dashed var(--line)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 11,
        textAlign: 'center',
      }}
    >
      {courant?.erreur ? 'Image indisponible' : 'Chargement…'}
    </div>
  );
}

const STYLE_CHAMP = {
  boxSizing: 'border-box' as const,
  width: '100%',
  padding: '8px 10px',
  border: '1px solid var(--line)',
  borderRadius: 7,
  background: 'var(--card-bg)',
  color: 'var(--ink)',
};

export default function HistoriqueMouvementsPhotosPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [filtres, setFiltres] = useState<FiltresPhotos>(FILTRES_VIDES);
  const [recherche, setRecherche] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [options, setOptions] = useState<OptionsFiltresPhotos>({ regions: [], mois: [], entreprises: [], ministeres: [] });
  const [resultat, setResultat] = useState<{ cle: string; donnees: PagePhotos | null; erreur: string }>({
    cle: '',
    donnees: null,
    erreur: '',
  });
  const [apercu, setApercu] = useState<PhotoMouvement | null>(null);
  const [aSupprimer, setASupprimer] = useState<PhotoMouvement | null>(null);
  const [suppressionEnCours, setSuppressionEnCours] = useState(false);
  const [message, setMessage] = useState('');

  // Recherche nom ménage / acheteur : appliquée après une courte pause de saisie.
  useEffect(() => {
    const minuterie = setTimeout(() => {
      setFiltres((actuels) => (actuels.beneficiaire === recherche ? actuels : { ...actuels, beneficiaire: recherche }));
      setPage(1);
    }, 350);
    return () => clearTimeout(minuterie);
  }, [recherche]);

  const cle = JSON.stringify({ filtres, page, version });
  const chargement = resultat.cle !== cle;

  useEffect(() => {
    let actif = true;
    listerPhotosMouvements({ ...filtres, page, limite: LIMITE })
      .then((donnees) => {
        if (actif) setResultat({ cle, donnees, erreur: '' });
      })
      .catch((e: unknown) => {
        if (!actif) return;
        setResultat((precedent) => ({
          cle,
          donnees: precedent.donnees,
          erreur: e instanceof Error ? e.message : 'Chargement des photos impossible.',
        }));
      });
    return () => {
      actif = false;
    };
  }, [cle, filtres, page]);

  useEffect(() => {
    let actif = true;
    obtenirOptionsFiltresPhotos()
      .then((valeurs) => {
        if (actif) setOptions(valeurs);
      })
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [version]);

  // Synchronisation immédiate : le serveur signale chaque nouveau mouvement.
  useEffect(() => {
    const rafraichir = () => setVersion((n) => n + 1);
    let socket: Socket | null = null;
    if (accessToken) {
      try {
        socket = io(`${URL_SERVEUR}/notifications`, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          auth: (callback) => callback({ token: useAuthStore.getState().accessToken ?? '' }),
        });
        socket.on('mouvements_photos_maj', rafraichir);
      } catch {
        socket = null;
      }
    }
    const minuterie = setInterval(rafraichir, INTERVALLE_REPLI_MS);
    return () => {
      clearInterval(minuterie);
      if (socket) {
        socket.off('mouvements_photos_maj', rafraichir);
        socket.disconnect();
      }
    };
  }, [accessToken]);

  const modifierFiltre = (champ: keyof FiltresPhotos, valeur: string) => {
    setFiltres((actuels) => ({ ...actuels, [champ]: valeur }));
    setPage(1);
  };

  const reinitialiser = () => {
    setFiltres(FILTRES_VIDES);
    setRecherche('');
    setPage(1);
  };

  const donnees = resultat.donnees;
  const total = donnees?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / LIMITE));
  const filtresActifs = useMemo(
    () => Object.values(filtres).some((valeur) => valeur !== '' && valeur !== undefined),
    [filtres],
  );

  const telecharger = (photo: PhotoMouvement) => {
    setMessage('');
    telechargerPhoto(photo).catch((e: unknown) => {
      setMessage(e instanceof Error ? e.message : 'Téléchargement impossible.');
    });
  };

  const confirmerSuppression = () => {
    if (!aSupprimer) return;
    setSuppressionEnCours(true);
    setMessage('');
    supprimerPhoto(aSupprimer.id)
      .then(() => {
        setASupprimer(null);
        if (apercu?.id === aSupprimer.id) setApercu(null);
        setVersion((n) => n + 1);
      })
      .catch((e: unknown) => {
        setMessage(e instanceof Error ? e.message : 'Suppression impossible.');
        setASupprimer(null);
      })
      .finally(() => setSuppressionEnCours(false));
  };

  return (
    <WorkspaceLayout tag="· PHAOS TRACE — Historique des mouvements">
      <PageHeader
        title="Historique des mouvements"
        subtitle="Photos prises sur le terrain et factures de paiement de chaque mouvement (distributions, ventes, retours et rebuts), mises à jour dès qu'un mouvement est enregistré."
        action={
          <button type="button" className="btn" disabled={chargement} onClick={() => setVersion((n) => n + 1)}>
            {chargement ? 'Actualisation…' : 'Actualiser'}
          </button>
        }
      />

      <section
        className="card"
        aria-label="Filtres"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
          gap: 10,
          padding: 14,
          marginBottom: 14,
          alignItems: 'end',
        }}
      >
        <label className="field">
          Mois
          <select value={filtres.mois} onChange={(e) => modifierFiltre('mois', e.target.value)} style={STYLE_CHAMP}>
            <option value="">Tous les mois</option>
            {options.mois.map((mois) => (
              <option key={mois} value={mois}>
                {libelleMois(mois)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Région
          <select value={filtres.region} onChange={(e) => modifierFiltre('region', e.target.value)} style={STYLE_CHAMP}>
            <option value="">Toutes les régions</option>
            {options.regions.map((region) => (
              <option key={region} value={region}>
                {region}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Type de mouvement
          <select
            value={filtres.type_mouvement}
            onChange={(e) => modifierFiltre('type_mouvement', e.target.value)}
            style={STYLE_CHAMP}
          >
            <option value="">Tous les mouvements</option>
            <optgroup label="Distributions">
              <option value="DISTRIBUTION_GRATUITE">{LIBELLES_TYPE_MOUVEMENT.DISTRIBUTION_GRATUITE}</option>
              <option value="DISTRIBUTION_SUBVENTIONNEE">{LIBELLES_TYPE_MOUVEMENT.DISTRIBUTION_SUBVENTIONNEE}</option>
            </optgroup>
            <optgroup label="Ventes">
              <option value="VENTE_REVENDEUR">{LIBELLES_TYPE_MOUVEMENT.VENTE_REVENDEUR}</option>
              <option value="VENTE_MENAGE_AGENT">{LIBELLES_TYPE_MOUVEMENT.VENTE_MENAGE_AGENT}</option>
              <option value="VENTE_MENAGE_REVENDEUR">{LIBELLES_TYPE_MOUVEMENT.VENTE_MENAGE_REVENDEUR}</option>
            </optgroup>
            <optgroup label="SAV">
              <option value="RETOUR">{LIBELLES_TYPE_MOUVEMENT.RETOUR}</option>
              <option value="REBUT">{LIBELLES_TYPE_MOUVEMENT.REBUT}</option>
            </optgroup>
          </select>
        </label>
        <label className="field">
          Nature
          <select value={filtres.nature} onChange={(e) => modifierFiltre('nature', e.target.value)} style={STYLE_CHAMP}>
            <option value="">Photos et factures</option>
            <option value="PHOTO">Photos terrain</option>
            <option value="FACTURE">Factures de paiement</option>
          </select>
        </label>
        <label className="field">
          Ménages / acheteurs
          <select
            value={filtres.beneficiaire_type}
            onChange={(e) => modifierFiltre('beneficiaire_type', e.target.value)}
            style={STYLE_CHAMP}
          >
            <option value="">Tous les bénéficiaires</option>
            <option value="MENAGE">Ménages</option>
            <option value="ACHETEUR">Acheteurs</option>
            <option value="REVENDEUR">Revendeurs</option>
          </select>
        </label>
        <label className="field">
          Nom du ménage / acheteur
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un nom…"
            style={STYLE_CHAMP}
          />
        </label>
        <label className="field">
          Entreprise
          <select
            value={filtres.entreprise_id}
            onChange={(e) => modifierFiltre('entreprise_id', e.target.value)}
            style={STYLE_CHAMP}
          >
            <option value="">Toutes les entreprises</option>
            {options.entreprises.map((entreprise) => (
              <option key={entreprise.id} value={entreprise.id}>
                {entreprise.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Ministère
          <select
            value={filtres.ministere_id}
            onChange={(e) => modifierFiltre('ministere_id', e.target.value)}
            style={STYLE_CHAMP}
          >
            <option value="">Tous les ministères</option>
            {options.ministeres.map((ministere) => (
              <option key={ministere.id} value={ministere.id}>
                {ministere.nom}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="btn" onClick={reinitialiser} disabled={!filtresActifs && !recherche}>
          Réinitialiser
        </button>
      </section>

      {(resultat.erreur || message) && (
        <p role="alert" className="section-error">
          {resultat.erreur || message}
        </p>
      )}

      <section className="card table-card">
        <div className="section-heading">
          <h2>Photos et factures des mouvements ({total})</h2>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Pièce</th>
                <th>Type de mouvement</th>
                <th>Date</th>
                <th>Région</th>
                <th>Ménage / acheteur</th>
                <th>Entreprise · projet</th>
                <th>N° de série</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(donnees?.items ?? []).map((photo) => (
                <tr key={photo.id}>
                  <td>
                    <ImagePhoto photo={photo} taille={64} onClick={() => setApercu(photo)} />
                  </td>
                  <td>
                    <BadgeType type={photo.type_mouvement} />
                    <span
                      className="cell-secondary"
                      style={{
                        display: 'block',
                        fontSize: 11,
                        marginTop: 4,
                        fontWeight: photo.nature === 'FACTURE' ? 700 : undefined,
                        color: photo.nature === 'FACTURE' ? '#b45309' : undefined,
                      }}
                    >
                      {libellePiece(photo)}
                      {photo.nombre_photos_mouvement > 1 && ` ${photo.rang} / ${photo.nombre_photos_mouvement}`}
                    </span>
                  </td>
                  <td>{formaterDate(photo.date_mouvement ?? photo.date_capture)}</td>
                  <td>{estDistribution(photo) ? photo.region ?? '—' : '—'}</td>
                  <td>
                    {photo.beneficiaire_nom ?? '—'}
                    {photo.beneficiaire_type && (
                      <span className="cell-secondary" style={{ display: 'block', fontSize: 11 }}>
                        {LIBELLES_BENEFICIAIRE[photo.beneficiaire_type]}
                      </span>
                    )}
                  </td>
                  <td>
                    {photo.entreprise_nom ?? '—'}
                    {(photo.projet_nom || photo.ministere_nom) && (
                      <span className="cell-secondary" style={{ display: 'block', fontSize: 11 }}>
                        {[photo.projet_nom, photo.ministere_nom].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="mono">{photo.numero_serie ?? '—'}</td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <button type="button" className="btn" title="Aperçu" aria-label={`Aperçu : ${libellePiece(photo)}`} onClick={() => setApercu(photo)}>
                        <Eye size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        title={`Télécharger : ${photo.nom_fichier}`}
                        aria-label={`Télécharger : ${libellePiece(photo)}`}
                        onClick={() => telecharger(photo)}
                      >
                        <Download size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        title="Supprimer"
                        aria-label={`Supprimer : ${libellePiece(photo)}`}
                        style={{ color: 'var(--danger-text, #dc2626)', borderColor: 'var(--danger-border, rgba(220,38,38,0.4))' }}
                        onClick={() => setASupprimer(photo)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {(donnees?.items.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={8} className="empty-cell">
                    {chargement && !donnees
                      ? 'Chargement des photos…'
                      : filtresActifs
                        ? 'Aucune pièce ne correspond aux filtres.'
                        : "Aucune photo ni facture de mouvement n'a encore été enregistrée."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          pageCount={pageCount}
          total={total}
          debut={total === 0 ? 0 : (page - 1) * LIMITE + 1}
          fin={Math.min(page * LIMITE, total)}
          onPageChange={setPage}
          libelle="photos"
        />
      </section>

      {apercu && (
        <Modal title={`${libellePiece(apercu)} · ${LIBELLES_TYPE_MOUVEMENT[apercu.type_mouvement] ?? apercu.type_mouvement}`} onClose={() => setApercu(null)} size="wide">
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
            <ImagePhoto photo={apercu} taille="max" />
            <dl
              style={{
                width: '100%',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                gap: 8,
                margin: 0,
              }}
            >
              {[
                ['Date du mouvement', formaterDate(apercu.date_mouvement ?? apercu.date_capture)],
                ['Région', apercu.region ?? '—'],
                [apercu.beneficiaire_type ? LIBELLES_BENEFICIAIRE[apercu.beneficiaire_type] : 'Bénéficiaire', apercu.beneficiaire_nom ?? '—'],
                ['Entreprise', apercu.entreprise_nom ?? '—'],
                ['Projet', apercu.projet_nom ?? '—'],
                ['Ministère', apercu.ministere_nom ?? '—'],
                ['N° de série', apercu.numero_serie ?? '—'],
                ['Nom du fichier', apercu.nom_fichier],
              ].map(([libelle, valeur]) => (
                <div key={libelle} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px' }}>
                  <dt className="cell-secondary" style={{ fontSize: 11 }}>{libelle}</dt>
                  <dd style={{ margin: 0, fontWeight: 600, wordBreak: 'break-word' }}>{valeur}</dd>
                </div>
              ))}
            </dl>
            <div className="row" style={{ gap: 8, justifyContent: 'flex-end', width: '100%' }}>
              <button type="button" className="btn" onClick={() => telecharger(apercu)}>
                <Download size={14} aria-hidden="true" /> Télécharger
              </button>
              <button
                type="button"
                className="btn"
                style={{ color: 'var(--danger-text, #dc2626)' }}
                onClick={() => setASupprimer(apercu)}
              >
                <Trash2 size={14} aria-hidden="true" /> Supprimer
              </button>
            </div>
          </div>
        </Modal>
      )}

      {aSupprimer && (
        <Modal title={aSupprimer.nature === 'FACTURE' ? 'Supprimer la facture' : 'Supprimer la photo'} onClose={() => !suppressionEnCours && setASupprimer(null)}>
          <p style={{ marginTop: 0 }}>
            Supprimer définitivement cette {aSupprimer.nature === 'FACTURE' ? 'facture de paiement' : 'photo'} (
            {LIBELLES_TYPE_MOUVEMENT[aSupprimer.type_mouvement]} du{' '}
            {formaterDate(aSupprimer.date_mouvement ?? aSupprimer.date_capture)}) ? Le mouvement lui-même est conservé.
            {aSupprimer.nature === 'FACTURE' && aSupprimer.type_mouvement === 'DISTRIBUTION_SUBVENTIONNEE' && (
              <strong style={{ display: 'block', marginTop: 8, color: '#b45309' }}>
                Cette distribution subventionnée n'aura plus de justificatif de paiement.
              </strong>
            )}
          </p>
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn" disabled={suppressionEnCours} onClick={() => setASupprimer(null)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              disabled={suppressionEnCours}
              onClick={confirmerSuppression}
            >
              {suppressionEnCours ? 'Suppression…' : 'Supprimer'}
            </button>
          </div>
        </Modal>
      )}
    </WorkspaceLayout>
  );
}
