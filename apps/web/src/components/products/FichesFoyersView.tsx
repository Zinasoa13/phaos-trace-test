import { useEffect, useMemo, useState } from 'react';
import { Maximize2, RefreshCw, Search } from 'lucide-react';
import Badge, { type Tone } from '../ui/Badge';
import Modal from '../ui/Modal';
import TablePagination from '../ui/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import { produitsApi, type FicheTechniqueFoyer } from '../../services/produits.api';
import FoyerIcon from './FoyerIcon';

const CONFORMITE: Record<string, [string, Tone]> = {
  conforme: ['Conforme', 'green'],
  valide: ['Validé', 'green'],
  en_attente: ['En attente d’essai', 'amber'],
  non_conforme: ['Non conforme', 'red'],
  non_conforme_mineur: ['Non conforme (mineur)', 'red'],
  non_conforme_majeur: ['Non conforme (majeur)', 'red'],
};

const LIBELLES_STOCK: Record<string, string> = {
  en_attente: 'En attente',
  en_stock: 'En stock',
  bloque: 'Bloqué',
  distribue: 'Distribué',
  sous_garantie: 'Sous garantie',
  reforme: 'Réformé',
};

const nombre = (valeur: number | null | undefined, unite = '') =>
  valeur === null || valeur === undefined ? '—' : `${valeur.toLocaleString('fr-FR')}${unite ? ` ${unite}` : ''}`;
const texte = (valeur: string | number | null | undefined) =>
  valeur === null || valeur === undefined || valeur === '' ? '—' : String(valeur);

function Groupe({ titre, lignes }: { titre: string; lignes: Array<[string, string]> }) {
  return (
    <section className="fiche__groupe">
      <h3>{titre}</h3>
      <dl>
        {lignes.map(([cle, valeur]) => (
          <div key={cle}>
            <dt>{cle}</dt>
            <dd>{valeur}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function DetailFiche({ fiche }: { fiche: FicheTechniqueFoyer }) {
  const c = fiche.caracteristiques;
  return (
    <div className="fiche__detail">
      <div className="fiche__refs">
        <span>Référence : <strong className="mono">{texte(fiche.reference_unique)}</strong></span>
        <span>{fiche.nombre_produits} foyer(s) · {fiche.unites} unité(s)</span>
      </div>

      <Groupe
        titre="Identification"
        lignes={[
          ['Catégorie', texte(c.categorie)],
          ['Combustible', texte(c.combustible)],
          ['Matériau', texte(c.materiau)],
          ['Dimensions', texte(c.dimensions)],
          ['Prix indicatif', nombre(c.prix_indicatif, 'Ar')],
        ]}
      />
      <Groupe
        titre="Performances"
        lignes={[
          ['Masse', nombre(c.masse, 'kg')],
          ['Rendement', nombre(c.rendement, '%')],
          ['Économie de combustible', nombre(c.economie_combustible, '%')],
          ['Durée de vie', texte(c.duree_vie)],
        ]}
      />
      <Groupe
        titre="Construction"
        lignes={[
          ['Chambre de combustion', c.chambre_combustion ? `${c.chambre_combustion} g` : '—'],
          ['Épaisseur insert', nombre(c.epaisseur_insert, 'mm')],
          ['Épaisseur coque', nombre(c.epaisseur_coque, 'mm')],
          ['Hauteur pose marmite', nombre(c.hauteur_pose_marmite, 'mm')],
        ]}
      />
      <Groupe
        titre="Conformité"
        lignes={[
          ['Norme de référence', texte(c.norme_reference)],
          ['Résultat d’essai', texte(c.resultat_essai)],
        ]}
      />
    </div>
  );
}

type VueFiche = 'minimaliste' | 'detaillee';

function FicheFoyer({
  fiche,
  afficherEntreprise,
  vue,
  onDetail,
}: {
  fiche: FicheTechniqueFoyer;
  afficherEntreprise: boolean;
  vue: VueFiche;
  onDetail: (fiche: FicheTechniqueFoyer) => void;
}) {
  // En vue minimaliste, le détail s'ouvre dans un modal.
  const detail = vue === 'detaillee';
  const c = fiche.caracteristiques;
  const [libelleConformite, toneConformite] = CONFORMITE[c.statut_conformite ?? ''] ?? ['Non renseigné', 'grey'];
  return (
    <article className={`card fiche${vue === 'minimaliste' ? ' fiche--compacte' : ''}`}>
      <header className="fiche__head">
        <FoyerIcon size={48} />
        <div className="fiche__titre">
          <h2>{texte(c.modele)}</h2>
          <span className="mono">{fiche.code_lot}</span>
          {afficherEntreprise && <small>{fiche.entreprise_nom ?? 'Non rattaché à une entreprise'}</small>}
        </div>
        <Badge tone={toneConformite}>{libelleConformite}</Badge>
      </header>

      {!detail && (
        <dl className="fiche__resume">
          <div><dt>Combustible</dt><dd>{texte(c.combustible)}</dd></div>
          <div><dt>Matériau</dt><dd>{texte(c.materiau)}</dd></div>
          <div><dt>Prix indicatif</dt><dd>{nombre(c.prix_indicatif, 'Ar')}</dd></div>
          <div><dt>Rendement</dt><dd>{nombre(c.rendement, '%')}</dd></div>
          <div><dt>Foyers</dt><dd>{fiche.nombre_produits} · {fiche.unites} unité(s)</dd></div>
          <div><dt>Norme</dt><dd>{texte(c.norme_reference)}</dd></div>
        </dl>
      )}

      {detail && <DetailFiche fiche={fiche} />}

      {vue === 'minimaliste' && (
        <button type="button" className="fiche__toggle" aria-haspopup="dialog" onClick={() => onDetail(fiche)}>
          Voir le détail
          <Maximize2 size={13} aria-hidden="true" />
        </button>
      )}

      <footer className="fiche__stock" aria-label="Répartition du stock">
        {Object.entries(fiche.stock).map(([statut, unites]) => (
          <span key={statut} className="chip chip-grey">
            {LIBELLES_STOCK[statut] ?? statut} : {unites}
          </span>
        ))}
      </footer>
    </article>
  );
}

/** Fiches techniques des foyers enregistrés (une par lot), pour superadmin et entreprise. */
export default function FichesFoyersView({ afficherEntreprise = false }: { afficherEntreprise?: boolean }) {
  const [fiches, setFiches] = useState<FicheTechniqueFoyer[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [recherche, setRecherche] = useState('');
  const [entreprise, setEntreprise] = useState('');
  const [rafraichir, setRafraichir] = useState(0);
  const [ouverte, setOuverte] = useState<FicheTechniqueFoyer | null>(null);
  // Vue minimaliste uniquement : le détail s'ouvre dans un modal.
  const vue: VueFiche = 'minimaliste';

  useEffect(() => {
    let actif = true;
    setChargement(true);
    setErreur('');
    produitsApi
      .listerFichesTechniques()
      .then((liste) => { if (actif) setFiches(liste); })
      .catch((e: Error) => { if (actif) setErreur(e.message); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, [rafraichir]);

  const entreprises = useMemo(
    () => Array.from(new Set(fiches.map((f) => f.entreprise_nom).filter((n): n is string => Boolean(n)))).sort((a, b) => a.localeCompare(b, 'fr-FR')),
    [fiches],
  );

  const affichees = useMemo(() => {
    const terme = recherche.trim().toLowerCase();
    return fiches.filter((f) => {
      if (entreprise && f.entreprise_nom !== entreprise) return false;
      if (!terme) return true;
      const c = f.caracteristiques;
      return [f.code_lot, c.modele, c.categorie, c.combustible, c.materiau, f.reference_unique, f.entreprise_nom]
        .some((v) => (v ?? '').toLowerCase().includes(terme));
    });
  }, [fiches, recherche, entreprise]);

  const pagination = usePagination(affichees, { pageSize: vue === 'minimaliste' ? 12 : 6, resetKey: `${recherche}|${entreprise}|${vue}` });

  return (
    <>
      <div className="card toolbar fiches-toolbar">
        <label className="search">
          <Search size={15} aria-hidden="true" />
          <input
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un modèle, un lot, un combustible…"
            aria-label="Rechercher une fiche technique"
          />
        </label>
        {afficherEntreprise && (
          <select value={entreprise} onChange={(e) => setEntreprise(e.target.value)} aria-label="Filtrer par entreprise">
            <option value="">Toutes les entreprises</option>
            {entreprises.map((nom) => <option key={nom} value={nom}>{nom}</option>)}
          </select>
        )}
        <button type="button" className="btn" onClick={() => setRafraichir((n) => n + 1)} disabled={chargement}>
          <RefreshCw size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Actualiser
        </button>
      </div>

      {erreur && <div role="alert" className="section-error">{erreur}</div>}
      {chargement && fiches.length === 0 && <p role="status">Chargement des fiches techniques…</p>}
      {!chargement && !erreur && affichees.length === 0 && (
        <div className="card empty-state">
          <FoyerIcon size={48} />
          <p>Aucune fiche technique à afficher.</p>
        </div>
      )}

      <div className={`fiches-grid${vue === 'minimaliste' ? ' fiches-grid--compacte' : ''}`}>
        {pagination.pageItems.map((fiche) => (
          <FicheFoyer key={fiche.id} fiche={fiche} afficherEntreprise={afficherEntreprise} vue={vue} onDetail={setOuverte} />
        ))}
      </div>
      <TablePagination {...pagination} onPageChange={pagination.setPage} libelle="fiches techniques" />

      {ouverte && (
        <Modal
          title={`Fiche technique — ${texte(ouverte.caracteristiques.modele)}`}
          onClose={() => setOuverte(null)}
          size="wide"
        >
          <div className="fiche-modal">
            <div className="fiche-modal__head">
              <FoyerIcon size={56} />
              <div className="fiche__titre">
                <span className="mono">{ouverte.code_lot}</span>
                {afficherEntreprise && <small>{ouverte.entreprise_nom ?? 'Non rattaché à une entreprise'}</small>}
              </div>
              {(() => {
                const [libelle, tone] = CONFORMITE[ouverte.caracteristiques.statut_conformite ?? ''] ?? ['Non renseigné', 'grey'];
                return <Badge tone={tone}>{libelle}</Badge>;
              })()}
            </div>
            <DetailFiche fiche={ouverte} />
            <div className="fiche__stock" aria-label="Répartition du stock">
              {Object.entries(ouverte.stock).map(([statut, unites]) => (
                <span key={statut} className="chip chip-grey">{LIBELLES_STOCK[statut] ?? statut} : {unites}</span>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
