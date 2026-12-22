import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import ClientMinistereEditModal from './ClientMinistereEditModal';
import { formaterTelephoneMadagascar } from '../../utils/telephoneMadagascar';
import {
  deleteClientInstitutionnel,
  fetchClientsInstitutionnels,
  libelleDolibarr,
  type ClientInstitutionnelItem,
  type ResultatDolibarrClient,
} from '../../services/imports.api';

const sansAccents = (texte: string) =>
  texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Case vide : signalée en rouge (elle figure aussi dans les anomalies). */
function cellule(valeur: ReactNode): ReactNode {
  const vide = valeur === null || valeur === undefined || (typeof valeur === 'string' && valeur.trim() === '');
  if (!vide) return valeur;
  return (
    <span style={{ color: '#dc2626', fontSize: 11, fontWeight: 700 }} title="Donnée manquante (signalée dans les anomalies)">
      Manquant
    </span>
  );
}

/**
 * Clients ministère enregistrés (superadmin) : données importées, contact au
 * format malgache, champs manquants signalés, modification et suppression.
 *
 * @param rechercheInitiale pré-remplit la recherche (lien « Corriger » des anomalies).
 * @param rafraichissement change après un import pour recharger la liste.
 */
export default function ClientsMinistereTable({
  rechercheInitiale = '',
  rafraichissement = 0,
}: {
  rechercheInitiale?: string;
  rafraichissement?: number;
}) {
  const [clients, setClients] = useState<ClientInstitutionnelItem[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  // Avertissement Dolibarr (opération PHAOS faite, mais Dolibarr non aligné).
  const [alerteDolibarr, setAlerteDolibarr] = useState('');

  /** Message de succès PHAOS + résultat de la synchronisation Dolibarr. */
  const annoncer = (texte: string, dolibarr?: ResultatDolibarrClient) => {
    const resultat = libelleDolibarr(dolibarr);
    setMessage(resultat.alerte ? texte : `${texte} ${resultat.texte}`);
    setAlerteDolibarr(resultat.alerte ? resultat.texte : '');
  };
  const [recherche, setRecherche] = useState(rechercheInitiale);
  const [clientEdite, setClientEdite] = useState<ClientInstitutionnelItem | null>(null);
  const [clientASupprimer, setClientASupprimer] = useState<ClientInstitutionnelItem | null>(null);
  const [suppression, setSuppression] = useState(false);

  // Les états ne sont mis à jour qu'à la réponse (pas d'appel synchrone dans l'effet).
  const charger = useCallback(
    () =>
      fetchClientsInstitutionnels('MINISTERE')
        .then((liste) => {
          setClients(liste);
          setErreur('');
        })
        .catch((e: unknown) =>
          setErreur(e instanceof Error ? e.message : 'Impossible de charger les clients ministère.'),
        )
        .finally(() => setChargement(false)),
    [],
  );

  useEffect(() => {
    void charger();
  }, [charger, rafraichissement]);

  const affiches = useMemo(() => {
    const terme = sansAccents(recherche.trim());
    if (!terme) return clients;
    return clients.filter((c) =>
      sansAccents(
        [c.id_ministere, c.nom, c.nom_responsable, c.contact, c.adresse, c.email, c.nom_projet].filter(Boolean).join(' '),
      ).includes(terme),
    );
  }, [clients, recherche]);

  const champsManquants = (c: ClientInstitutionnelItem) =>
    [c.nom, c.nom_responsable, c.contact, c.adresse, c.email].filter((v) => !v || !v.trim()).length;
  const incomplets = clients.filter((c) => champsManquants(c) > 0).length;

  const confirmerSuppression = async () => {
    if (!clientASupprimer) return;
    setSuppression(true);
    setErreur('');
    setMessage('');
    setAlerteDolibarr('');
    try {
      const { dolibarr } = await deleteClientInstitutionnel(clientASupprimer.id);
      annoncer(`Client « ${clientASupprimer.nom} » supprimé.`, dolibarr);
      setClientASupprimer(null);
      await charger();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Suppression impossible.');
      setClientASupprimer(null);
    } finally {
      setSuppression(false);
    }
  };

  return (
    <section className="card" style={{ padding: 20, marginBottom: 20 }} aria-label="Clients ministère enregistrés">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <h2 style={{ margin: 0 }}>Clients Ministère enregistrés</h2>
        <span className="cell-secondary">
          {clients.length} client(s){incomplets > 0 ? ` · ${incomplets} incomplet(s), signalé(s) dans les anomalies` : ''}
        </span>
      </div>
      <input
        type="search"
        placeholder="Rechercher (nom, responsable, contact, email…)"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        style={{ margin: '12px 0', width: '100%', maxWidth: 420, padding: '8px 10px' }}
      />
      {erreur && <p role="alert" style={{ color: 'var(--danger-text)' }}>{erreur}</p>}
      {message && <p role="status" style={{ color: 'var(--success-text)' }}>{message}</p>}
      {alerteDolibarr && <p role="alert" style={{ color: '#b45309' }}>{alerteDolibarr}</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>ID</th>
              <th>Organisation</th>
              <th>Responsable</th>
              <th>Contact</th>
              <th>Adresse</th>
              <th>Email</th>
              <th>Projet(s)</th>
              <th>Abonnement</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {chargement && clients.length === 0 ? (
              <tr><td colSpan={9}>Chargement…</td></tr>
            ) : affiches.length === 0 ? (
              <tr><td colSpan={9}>{recherche ? 'Aucun client ne correspond à la recherche.' : 'Aucun client ministère enregistré.'}</td></tr>
            ) : (
              affiches.map((c) => (
                <tr key={c.id}>
                  <td><code>{c.id_ministere}</code></td>
                  <td>{cellule(c.nom)}</td>
                  <td>{cellule(c.nom_responsable)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{cellule(formaterTelephoneMadagascar(c.contact))}</td>
                  <td>{cellule(c.adresse)}</td>
                  <td>{cellule(c.email)}</td>
                  <td>{c.nom_projet ?? '—'}</td>
                  <td>{c.statut_abonnement ?? '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn" title="Modifier" aria-label={`Modifier ${c.nom}`} onClick={() => setClientEdite(c)} style={{ padding: '4px 8px', marginRight: 4 }}>
                      <Pencil size={14} />
                    </button>
                    <button type="button" className="btn" title="Supprimer" aria-label={`Supprimer ${c.nom}`} onClick={() => setClientASupprimer(c)} style={{ padding: '4px 8px', color: '#dc2626' }}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {clientEdite && (
        <ClientMinistereEditModal
          client={clientEdite}
          onClose={() => setClientEdite(null)}
          onSaved={(dolibarr) => {
            annoncer(`Client « ${clientEdite.nom} » mis à jour.`, dolibarr);
            setClientEdite(null);
            void charger();
          }}
        />
      )}
      {clientASupprimer && (
        <Modal title="Supprimer le client ministère" onClose={() => !suppression && setClientASupprimer(null)}>
          <p style={{ marginTop: 0 }}>
            Supprimer définitivement <strong>{clientASupprimer.nom}</strong> et son (ses) compte(s) de connexion
            {clientASupprimer.email ? <> ({clientASupprimer.email})</> : null} ? Un ministère rattaché à un projet ne peut
            pas être supprimé.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn" disabled={suppression} onClick={() => setClientASupprimer(null)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              disabled={suppression}
              onClick={() => void confirmerSuppression()}
            >
              {suppression ? 'Suppression…' : 'Supprimer'}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
