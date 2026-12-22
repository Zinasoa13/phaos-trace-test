import type {
  MouvementCartographie,
  RegionCartographie,
} from '../../types/cartographie.types';
import {
  cleRegion,
  couleurMouvement,
  estVenteAcheteur,
  libellePointMouvement,
  formaterDateMouvement,
  libellePrecision,
  libelleTypeMouvement,
  typeAffiche,
} from './CarteCartographie';
import InformationsAcheteur from './InformationsAcheteur';
import LieuPointMouvement from './LieuPointMouvement';

interface FicheTerritorialePanelProps {
  modeMinistere?: boolean;
  regionSelectionnee: string;
  agregat?: RegionCartographie;
  mouvements: MouvementCartographie[];
  mouvementSelectionne: MouvementCartographie | null;
  onSelectMouvement: (mouvement: MouvementCartographie | null) => void;
}

function nombre(value: number | null | undefined): string {
  return (value ?? 0).toLocaleString('fr-FR');
}

export default function FicheTerritorialePanel({
  modeMinistere = false,
  regionSelectionnee,
  agregat,
  mouvements,
  mouvementSelectionne,
  onSelectMouvement,
}: FicheTerritorialePanelProps) {
  const region = regionSelectionnee.trim();
  const afficherFiche = Boolean(region) || Boolean(mouvementSelectionne);

  return (
    <aside className="card" style={{ padding: 16, minHeight: 200 }}>
      <h2 style={{ marginTop: 0, fontSize: 16 }}>Fiche territoriale</h2>

      {!afficherFiche ? (
        <p style={{ color: 'var(--muted)' }}>
          Cliquez sur une région ou un marqueur de mouvement pour afficher les
          données réelles de la base.
        </p>
      ) : (
        <>
          <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>
              {region || 'Mouvement sélectionné'}
            </strong>
            <button
              type="button"
              className="btn"
              onClick={() => onSelectMouvement(null)}
            >
              Vue région
            </button>
          </div>

          {agregat ? (
            <section
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                marginTop: 12,
              }}
            >
              <div className="card" style={{ padding: 10 }}>
                <span className="cell-secondary">Ménages</span>
                <strong style={{ display: 'block', fontSize: 20 }}>
                  {nombre(agregat.menages_total)}
                </strong>
              </div>
              <div className="card" style={{ padding: 10 }}>
                <span className="cell-secondary">
                  {modeMinistere ? 'Distributions' : 'Mouvements'}
                </span>
                <strong style={{ display: 'block', fontSize: 20 }}>
                  {nombre(
                    modeMinistere
                      ? agregat.distributions
                      : agregat.mouvements_total,
                  )}
                </strong>
              </div>
              {!modeMinistere && (
                <div className="card" style={{ padding: 10 }}>
                  <span className="cell-secondary">Ventes</span>
                  <strong style={{ display: 'block', fontSize: 18 }}>
                    {nombre(agregat.menages_vente)}
                  </strong>
                </div>
              )}
              <div className="card" style={{ padding: 10 }}>
                  <span className="cell-secondary">
                    {modeMinistere ? 'Ménages distribués' : 'Distributions'}
                  </span>
                  <strong style={{ display: 'block', fontSize: 18 }}>
                    {nombre(agregat.menages_distribution)}
                  </strong>
                </div>
              <div className="card" style={{ padding: 10 }}>
                <span className="cell-secondary">
                  {modeMinistere ? "Suivis d'usage" : 'Mouvements SAV'}
                </span>
                <strong style={{ display: 'block', fontSize: 18 }}>
                  {nombre(agregat.sav)}
                </strong>
              </div>
              {!modeMinistere && (
                <div className="card" style={{ padding: 10 }}>
                  <span className="cell-secondary">Non définis</span>
                  <strong style={{ display: 'block', fontSize: 18 }}>
                    {nombre(agregat.menages_non_definis)}
                  </strong>
                </div>
              )}
              <div className="card" style={{ padding: 10 }}>
                <span className="cell-secondary">Taux de couverture</span>
                <strong style={{ display: 'block', fontSize: 18 }}>
                  {agregat.taux_couverture.toLocaleString('fr-FR')} %
                </strong>
              </div>
            </section>
          ) : (
            <p className="cell-secondary" style={{ marginTop: 8 }}>
              Aucun agrégat régional disponible pour cette sélection.
            </p>
          )}

          {mouvementSelectionne && (
            <section
              className="card"
              style={{ padding: 12, marginTop: 12, borderLeft: `4px solid ${couleurMouvement(typeAffiche(mouvementSelectionne))}` }}
            >
              <strong>{libelleTypeMouvement(typeAffiche(mouvementSelectionne))}</strong>
              <p className="cell-secondary" style={{ margin: '4px 0' }}>
                {formaterDateMouvement(mouvementSelectionne.date_mouvement)}
              </p>
              <p style={{ margin: '2px 0', fontSize: 13 }}>
                <strong>Produit :</strong>{' '}
                {mouvementSelectionne.numero_serie ?? '—'}
              </p>
              <p style={{ margin: '2px 0', fontSize: 13 }}>
                <strong>
                  {estVenteAcheteur(mouvementSelectionne.type_mouvement)
                    ? 'Acheteur :'
                    : 'Ménage :'}
                </strong>{' '}
                {mouvementSelectionne.menage ??
                  mouvementSelectionne.menage_id ??
                  '—'}
              </p>
              {!estVenteAcheteur(mouvementSelectionne.type_mouvement) && (
                <p style={{ margin: '2px 0', fontSize: 13 }}>
                  <strong>N° série ménage :</strong>{' '}
                  {mouvementSelectionne.menage_numero_serie ?? '—'}
                </p>
              )}
              <p style={{ margin: '2px 0', fontSize: 13 }}>
                <strong>Région :</strong>{' '}
                {cleRegion(mouvementSelectionne.region)}
              </p>
              <p style={{ margin: '2px 0', fontSize: 13 }}>
                <strong>
                  {libellePointMouvement(mouvementSelectionne.type_mouvement)} :
                </strong>{' '}
                <LieuPointMouvement mouvement={mouvementSelectionne} />
              </p>
              <p style={{ margin: '2px 0', fontSize: 13 }}>
                <strong>
                  {mouvementSelectionne.type_mouvement === 'SAV_SUIVI'
                    ? 'Agent de suivi :'
                    : modeMinistere
                      ? 'Agent de distribution :'
                      : 'Agent / revendeur :'}
                </strong>{' '}
                {mouvementSelectionne.agent ??
                  (!modeMinistere ? mouvementSelectionne.revendeur : null) ??
                  '—'}
              </p>
              <p style={{ margin: '2px 0', fontSize: 13 }}>
                <strong>Position :</strong>{' '}
                {libellePrecision(mouvementSelectionne.precision_position)}
              </p>
              <InformationsAcheteur mouvement={mouvementSelectionne} />
            </section>
          )}

          <section style={{ marginTop: 14 }}>
            <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>
              {modeMinistere ? "Distributions et suivis d'usage" : 'Mouvements enregistrés'}{' '}
              ({nombre(mouvements.length)})
            </h3>
            {mouvements.length === 0 ? (
              <p className="cell-secondary">
                Aucun mouvement enregistré dans cette région.
              </p>
            ) : (
              <ul
                style={{
                  listStyle: 'none',
                  padding: 0,
                  margin: 0,
                  display: 'grid',
                  gap: 6,
                  maxHeight: 320,
                  overflowY: 'auto',
                }}
              >
                {mouvements.slice(0, 100).map((mouvement) => {
                  const actif = mouvementSelectionne?.id === mouvement.id;
                  return (
                    <li key={mouvement.id}>
                      <button
                        type="button"
                        className={actif ? 'btn primary' : 'btn'}
                        onClick={() => onSelectMouvement(mouvement)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          display: 'grid',
                          gap: 2,
                          padding: '8px 10px',
                        }}
                      >
                        <span style={{ fontSize: 12, fontWeight: 700 }}>
                          <span
                            style={{
                              color: couleurMouvement(typeAffiche(mouvement)),
                              marginRight: 6,
                            }}
                          >
                            ●
                          </span>
                          {libelleTypeMouvement(typeAffiche(mouvement))}
                        </span>
                        <span style={{ fontSize: 11 }}>
                          {mouvement.numero_serie ?? mouvement.produit_id ?? mouvement.id}
                          {' · '}
                          {formaterDateMouvement(mouvement.date_mouvement)}
                        </span>
                        <span style={{ fontSize: 11 }}>
                          {cleRegion(mouvement.region)}
                          {' · '}
                          {libellePrecision(mouvement.precision_position)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </aside>
  );
}
