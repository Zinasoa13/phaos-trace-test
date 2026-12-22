import { useState } from 'react';
import { Link } from 'react-router-dom';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import Modal from '../components/ui/Modal';
import RechercheProduitDebounce from '../components/products/RechercheProduitDebounce';
import { produitsApi } from '../services/produits.api';

export default function RechercheProduitPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [purging, setPurging] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  const handlePurgerProduits = async () => {
    setPurging(true);
    setError('');
    setStatusMessage('');
    try {
      const res = await produitsApi.supprimerProduitsImportes();
      setConfirmOpen(false);
      setStatusMessage(`${res.produits_supprimes} produit(s) importé(s) supprimé(s) en base.`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Impossible de supprimer les produits importés.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <WorkspaceLayout tag="· COOKTRACE — Produits et traçabilité">
      <header className="page-heading">
        <div>
          <h1>Produits / traçabilité</h1>
          <p className="sub">Retrouvez un équipement par son numéro de série, puis consultez son parcours.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn"
            style={{ color: 'var(--danger-text)', borderColor: 'var(--danger-border)' }}
            disabled={purging}
            onClick={() => setConfirmOpen(true)}
          >
            Supprimer les données
          </button>
          <Link to="/admin" className="btn">Administration</Link>
        </div>
      </header>

      {error && <p role="alert" style={{ color: 'var(--danger-text)' }}>{error}</p>}
      {statusMessage && <p role="status" style={{ color: 'var(--success-text)' }}>{statusMessage}</p>}

      {confirmOpen && (
        <Modal title="Confirmer la suppression des données produits" onClose={() => !purging && setConfirmOpen(false)}>
          <p style={{ marginTop: 0 }}>
            Voulez-vous vraiment supprimer tous les produits importés ainsi que leurs QR codes, stocks et distributions associés ?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
            <button type="button" className="btn" disabled={purging} onClick={() => setConfirmOpen(false)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn primary"
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
              disabled={purging}
              onClick={() => void handlePurgerProduits()}
            >
              {purging ? 'Suppression…' : 'Confirmer la suppression'}
            </button>
          </div>
        </Modal>
      )}

      <section className="card product-search-card">
        <h2>Recherche produit</h2>
        <RechercheProduitDebounce />
      </section>
    </WorkspaceLayout>
  );
}
