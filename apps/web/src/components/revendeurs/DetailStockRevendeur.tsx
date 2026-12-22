import { useState } from 'react';
import FicheProduitModal from '../products/FicheProduitModal';

export interface ProduitStockRevendeur {
  produit_id: string;
  numero_serie: string;
  statut: 'EN_STOCK_CHEZ_REVENDEUR' | 'VENDU';
  date_cession: string;
  date_vente_finale: string | null;
}

function formaterDate(date: string | null): string {
  if (!date) return '—';
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? date
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
}

/**
 * Détail du stock d'un revendeur : un produit par ligne. Un clic sur une
 * ligne ouvre la fiche produit (avec son QR code) dans une modale.
 */
export default function DetailStockRevendeur({ produits }: { produits: ProduitStockRevendeur[] }) {
  const [selection, setSelection] = useState<ProduitStockRevendeur | null>(null);

  return (
    <>
      <table style={{ width: '100%' }}>
        <thead>
          <tr>
            <th>N° de série</th>
            <th>Statut</th>
            <th>Reçu le (vente à revendeur)</th>
            <th>Vendu le (vente finale par revendeur)</th>
          </tr>
        </thead>
        <tbody>
          {produits.map((produit) => {
            const vendu = produit.statut === 'VENDU';
            return (
              <tr
                key={produit.produit_id}
                onClick={() => setSelection(produit)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelection(produit);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Ouvrir la fiche du produit ${produit.numero_serie}`}
                title="Voir la fiche produit et son QR code"
                style={{ cursor: 'pointer' }}
              >
                <td className="strong-cell" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>
                  {produit.numero_serie}
                </td>
                <td>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 10px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                      color: vendu ? '#15803d' : '#c2410c',
                      background: vendu ? 'rgba(22,163,74,0.14)' : 'rgba(234,88,12,0.14)',
                    }}
                  >
                    {vendu ? 'Vendu' : 'En stock chez revendeur'}
                  </span>
                </td>
                <td>{formaterDate(produit.date_cession)}</td>
                <td>{formaterDate(produit.date_vente_finale)}</td>
              </tr>
            );
          })}
          {produits.length === 0 && (
            <tr>
              <td colSpan={4} className="empty-cell">
                Aucun produit reçu par ce revendeur.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {selection && (
        <FicheProduitModal
          produitId={selection.produit_id}
          numeroSerie={selection.numero_serie}
          onClose={() => setSelection(null)}
        />
      )}
    </>
  );
}
