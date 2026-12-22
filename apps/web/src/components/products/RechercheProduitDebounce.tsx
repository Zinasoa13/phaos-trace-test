import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Loader2, Search, SearchX, X } from 'lucide-react';
import { produitsApi, type Produit } from '../../services/produits.api';
import QrCodeImage from './QrCodeImage';

const toneQr = (statut?: string) =>
  statut === 'active' ? 'green' : statut === 'bloque' ? 'red' : 'amber';

export default function RechercheProduitDebounce() {
  const [query, setQuery] = useState('');
  const [resultats, setResultats] = useState<Produit[]>([]);
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const [actif, setActif] = useState(-1);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    const valeur = query.trim();
    if (!valeur) {
      setResultats([]);
      setErreur('');
      setActif(-1);
      return;
    }
    let annule = false;
    const timer = window.setTimeout(async () => {
      setChargement(true);
      try {
        const produits = await produitsApi.rechercher(valeur);
        if (!annule) { setResultats(produits); setErreur(''); setActif(-1); }
      } catch (e) {
        if (!annule) {
          setResultats([]);
          setErreur((e as Error).message === 'Produit non trouvé' ? 'Aucun produit trouvé' : 'Recherche indisponible');
        }
      } finally { if (!annule) setChargement(false); }
    }, 300);
    return () => { annule = true; window.clearTimeout(timer); };
  }, [query]);

  const ouvrir = (produit: Produit) => navigate(`/products/${produit.id}`);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (resultats.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActif((i) => (i + 1) % resultats.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((i) => (i <= 0 ? resultats.length - 1 : i - 1));
    } else if (e.key === 'Enter' && actif >= 0) {
      e.preventDefault();
      ouvrir(resultats[actif]);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  const ouvert = chargement || !!erreur || resultats.length > 0;

  return (
    <div className="psearch">
      <label className="sr-only" htmlFor="recherche-produit">Rechercher un produit</label>
      <div className="psearch__field">
        <Search size={18} className="psearch__icon" aria-hidden="true" />
        <input
          id="recherche-produit"
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Numéro de série (ex. PM07)"
          autoComplete="off"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={listId}
          aria-activedescendant={actif >= 0 ? `${listId}-${actif}` : undefined}
        />
        {chargement ? (
          <Loader2 size={16} className="psearch__spin" aria-hidden="true" />
        ) : query ? (
          <button
            type="button"
            className="psearch__clear"
            aria-label="Effacer la recherche"
            onClick={() => { setQuery(''); inputRef.current?.focus(); }}
          >
            <X size={15} />
          </button>
        ) : null}
      </div>

      {!query.trim() && (
        <p className="psearch__hint">
          Saisissez un numéro de série pour afficher la fiche et le parcours complet du produit.
        </p>
      )}

      {ouvert && (
        <ul id={listId} className="psearch__list" role="listbox">
          {chargement && <li className="psearch__state">Recherche…</li>}
          {!chargement && erreur && (
            <li className="psearch__state"><SearchX size={16} aria-hidden="true" /> {erreur}</li>
          )}
          {!chargement && resultats.map((produit, i) => (
            <li key={produit.id} id={`${listId}-${i}`} role="option" aria-selected={i === actif}>
              <button
                type="button"
                className={`psearch__item${i === actif ? ' is-active' : ''}`}
                onMouseEnter={() => setActif(i)}
                onClick={() => ouvrir(produit)}
              >
                {produit.codeQr?.code ? (
                  <QrCodeImage
                    code={produit.codeQr.code}
                    alt={`QR code du produit ${produit.numero_serie}`}
                    size={52}
                  />
                ) : (
                  <span className="psearch__noqr" aria-hidden="true"><Boxes size={22} /></span>
                )}
                <span className="psearch__body">
                  <strong className="mono">{produit.numero_serie}</strong>
                  <span className="psearch__model">{produit.modele}</span>
                  <span className="psearch__chips">
                    <span className="chip chip-blue">Stock : {produit.statut_stock || 'inconnu'}</span>
                    {produit.statut_vente && <span className="chip chip-pink">{produit.statut_vente}</span>}
                    <span className={`chip chip-${toneQr(produit.codeQr?.statut)}`}>
                      QR : {produit.codeQr?.statut || 'non attribué'}
                    </span>
                    {produit.reference_lot && <span className="chip chip-grey">Lot : {produit.reference_lot}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
