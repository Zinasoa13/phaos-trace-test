import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../ui/Modal';
import QrCodeImage from './QrCodeImage';
import FoyerIcon from './FoyerIcon';
import {
  COULEURS_MOUVEMENT,
  produitsApi,
  type ProduitDetails,
} from '../../services/produits.api';

interface FicheProduitModalProps {
  produitId: string;
  /** Numéro de série affiché pendant le chargement. */
  numeroSerie?: string;
  onClose: () => void;
}

interface EtatFiche {
  id: string;
  produit: ProduitDetails | null;
  erreur: string;
}

function formaterDate(valeur: string): string {
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? valeur : date.toLocaleDateString('fr-FR');
}

/** Fiche produit résumée (caractéristiques, situation, QR code) en modale. */
export default function FicheProduitModal({ produitId, numeroSerie, onClose }: FicheProduitModalProps) {
  const [etat, setEtat] = useState<EtatFiche>({ id: '', produit: null, erreur: '' });

  useEffect(() => {
    let actif = true;
    produitsApi
      .obtenir(produitId)
      .then((produit) => {
        if (actif) setEtat({ id: produitId, produit, erreur: '' });
      })
      .catch((e: unknown) => {
        if (actif) {
          setEtat({
            id: produitId,
            produit: null,
            erreur: e instanceof Error ? e.message : 'Fiche produit indisponible.',
          });
        }
      });
    return () => {
      actif = false;
    };
  }, [produitId]);

  const courant = etat.id === produitId ? etat : null;
  const produit = courant?.produit ?? null;
  const titre = `Fiche produit · ${produit?.numero_serie ?? numeroSerie ?? ''}`;

  return (
    <Modal title={titre} onClose={onClose} size="wide">
      {!courant && (
        <p role="status" className="cell-secondary">
          Chargement de la fiche produit…
        </p>
      )}
      {courant?.erreur && (
        <p role="alert" className="section-error">
          {courant.erreur}
        </p>
      )}
      {produit && <ContenuFiche produit={produit} />}
    </Modal>
  );
}

function ContenuFiche({ produit }: { produit: ProduitDetails }) {
  const situation = produit.situation;
  const mouvement = situation?.dernier_mouvement ?? null;
  const couleur = mouvement
    ? COULEURS_MOUVEMENT[mouvement.type] ?? {
        bg: 'rgba(148,163,184,0.15)',
        border: 'rgba(148,163,184,0.5)',
        text: '#94a3b8',
      }
    : null;

  const lignes: Array<[string, string | number | null | undefined]> = [
    ['Modèle', produit.modele],
    ['Catégorie', produit.categorie],
    ['Combustible', produit.combustible],
    ['Matériau', produit.materiau],
    ['Dimensions', produit.dimensions],
    ['Prix indicatif', produit.prix_indicatif],
    ['Conformité', produit.statut_conformite],
    ['Statut stock', produit.statut_stock],
    ['Statut de vente', produit.statut_vente],
    ['Lot produit', produit.lotProduit?.code_lot ?? produit.numero_lot],
  ];
  const garantie = situation?.garantie
    ? `${situation.garantie.statut === 'actif' ? 'Active' : 'Expirée'} · ${Math.round(
        situation.garantie.pourcentage_restant,
      )} % restant · expire le ${formaterDate(situation.garantie.date_expiration)}`
    : 'Aucune garantie active';

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <div style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
          {produit.codeQr?.code ? (
            <>
              <QrCodeImage code={produit.codeQr.code} alt={`QR code du produit ${produit.numero_serie}`} size={200} />
              <code className="mono" style={{ fontSize: 11, maxWidth: 200, wordBreak: 'break-all', textAlign: 'center' }}>
                {produit.codeQr.code}
              </code>
              <span className="cell-secondary" style={{ fontSize: 12 }}>
                QR : {produit.codeQr.statut}
              </span>
            </>
          ) : (
            <div
              style={{
                width: 200,
                height: 200,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px dashed var(--line)',
                borderRadius: 8,
                textAlign: 'center',
                padding: 12,
              }}
              className="cell-secondary"
            >
              Aucun QR code associé à ce produit
            </div>
          )}
        </div>

        <div style={{ flex: '1 1 300px', display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FoyerIcon size={40} />
            <div>
              <strong style={{ fontSize: 18 }}>{produit.numero_serie}</strong>
              <div className="cell-secondary">{produit.modele}</div>
            </div>
          </div>
          <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8, margin: 0 }}>
            {lignes
              .filter(([, valeur]) => valeur !== undefined && valeur !== null && valeur !== '')
              .map(([label, valeur]) => (
                <div key={label} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px' }}>
                  <dt className="cell-secondary" style={{ fontSize: 11 }}>{label}</dt>
                  <dd style={{ margin: 0, fontWeight: 600 }}>{valeur}</dd>
                </div>
              ))}
          </dl>
        </div>
      </div>

      {situation && (
        <section style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 12 }}>
          <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>Situation actuelle</h3>
          <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8, margin: 0 }}>
            <div>
              <dt className="cell-secondary" style={{ fontSize: 11 }}>Détenteur actuel</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>
                {situation.possesseur ? `${situation.possesseur.nom} (${situation.possesseur.type})` : 'Aucun détenteur'}
              </dd>
            </div>
            <div>
              <dt className="cell-secondary" style={{ fontSize: 11 }}>Dernier mouvement</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>
                {mouvement && couleur ? (
                  <>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '2px 10px',
                        borderRadius: 999,
                        fontSize: 12,
                        background: couleur.bg,
                        border: `1px solid ${couleur.border}`,
                        color: couleur.text,
                      }}
                    >
                      {mouvement.type}
                    </span>{' '}
                    <span className="cell-secondary">· {formaterDate(mouvement.date)}</span>
                  </>
                ) : (
                  'Aucun mouvement'
                )}
              </dd>
            </div>
            <div>
              <dt className="cell-secondary" style={{ fontSize: 11 }}>Garantie</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{garantie}</dd>
            </div>
          </dl>
        </section>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Link to={`/products/${produit.id}`} className="btn">
          Ouvrir la fiche complète
        </Link>
      </div>
    </div>
  );
}
