import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import {
  fetchSuivisUsageMinistere,
  type FicheSuiviUsage,
} from '../../services/suivi-usage.api';

const LIBELLES_DETAIL: Record<string, string> = {
  utilise_regulierement_partiellement: 'Utilisé régulièrement / partiellement',
  mauvaises_pratiques: "Mauvaises pratiques d'usage",
  jamais_utilise: 'Jamais utilisé',
  casse: 'Casse',
  defaut_fabrication: 'Défaut de fabrication',
  inadaptation_marmites_locales:
    'Inadaptation aux habitudes culinaires / marmites locales',
  poignee_desserree: 'Poignée desserrée',
  allumage_difficile: 'Allumage difficile',
};

function formaterDate(valeur: string | null | undefined, avecHeure = true): string {
  if (!valeur) return '—';
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(
    'fr-FR',
    avecHeure ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'medium' },
  );
}

function constat(fiche: FicheSuiviUsage): string {
  const detail = fiche.detail_incident ?? fiche.detail_utilisation;
  return detail ? LIBELLES_DETAIL[detail] ?? detail : '—';
}

function Etoiles({ note }: { note: number }) {
  return (
    <span aria-label={`${note} sur 5`} style={{ color: '#f59e0b', letterSpacing: 1 }}>
      {'★'.repeat(Math.max(0, Math.min(5, note)))}
      <span style={{ color: 'var(--line)' }}>{'★'.repeat(Math.max(0, 5 - note))}</span>
    </span>
  );
}

function Champs({ lignes }: { lignes: Array<[string, ReactNode]> }) {
  return (
    <dl
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(150px, auto) 1fr',
        gap: '6px 12px',
        margin: 0,
      }}
    >
      {lignes.map(([libelle, valeur]) => (
        <div key={libelle} style={{ display: 'contents' }}>
          <dt style={{ color: 'var(--muted)' }}>{libelle}</dt>
          <dd style={{ margin: 0 }}>{valeur ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function InstitutionnelSuiviUsagePage() {
  const [suivis, setSuivis] = useState<FicheSuiviUsage[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [recherche, setRecherche] = useState('');
  const [categorie, setCategorie] = useState<'TOUS' | 'utilisation' | 'incident'>('TOUS');
  const [selection, setSelection] = useState<FicheSuiviUsage | null>(null);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur('');
    try {
      setSuivis(await fetchSuivisUsageMinistere());
    } catch (cause: unknown) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Impossible de charger les suivis d’usage.',
      );
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const suivisAffiches = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase('fr');
    return suivis.filter((fiche) => {
      if (categorie !== 'TOUS' && fiche.categorie_suivi !== categorie) return false;
      if (!terme) return true;
      return [
        fiche.menage.nom,
        fiche.menage.numero_serie,
        fiche.menage.identifiant_saisi,
        fiche.menage.region,
        fiche.menage.projet,
        fiche.produit.numero_serie,
        fiche.agent.nom,
      ].some((champ) => champ?.toLocaleLowerCase('fr').includes(terme));
    });
  }, [suivis, recherche, categorie]);

  const totalIncidents = suivis.filter((s) => s.categorie_suivi === 'incident').length;
  const totalSensibilises = suivis.filter((s) => s.sensibilisation_realisee).length;
  const satisfactionMoyenne = suivis.length
    ? suivis.reduce((total, s) => total + s.satisfaction_etoiles, 0) / suivis.length
    : 0;

  return (
    <WorkspaceLayout basePath="/institution" tag="· PHAOS TRACE — Suivi d’usage">
      <header className="page-heading">
        <div>
          <h1>Suivi d’usage</h1>
          <p className="sub">
            Suivis d’usage SAV réalisés chez les ménages bénéficiaires de vos projets.
          </p>
        </div>
        <button className="btn" onClick={() => void charger()} disabled={chargement}>
          {chargement ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      <div className="grid g4" style={{ marginBottom: 14 }}>
        {[
          ['Suivis réalisés', suivis.length.toLocaleString('fr-FR')],
          ['Incidents signalés', totalIncidents.toLocaleString('fr-FR')],
          ['Sensibilisations réalisées', totalSensibilises.toLocaleString('fr-FR')],
          ['Satisfaction moyenne', `${satisfactionMoyenne.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / 5`],
        ].map(([libelle, valeur]) => (
          <div className="card" key={libelle} style={{ padding: 14 }}>
            <small className="cell-secondary">{libelle}</small>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{valeur}</div>
          </div>
        ))}
      </div>

      <section
        className="card"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 14, padding: 14 }}
      >
        <select
          aria-label="Filtrer par constat"
          value={categorie}
          onChange={(event) => setCategorie(event.target.value as typeof categorie)}
          style={{ padding: '8px 12px', border: '1px solid var(--line)', borderRadius: 7, background: 'var(--card-bg)', color: 'var(--ink)' }}
        >
          <option value="TOUS">Tous les constats</option>
          <option value="utilisation">Utilisation</option>
          <option value="incident">Incident</option>
        </select>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search
            size={14}
            aria-hidden="true"
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
          />
          <input
            type="search"
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Rechercher un ménage, produit, région, projet, agent…"
            aria-label="Rechercher un suivi d’usage"
            style={{ boxSizing: 'border-box', width: '100%', padding: '8px 12px 8px 30px', border: '1px solid var(--line)', borderRadius: 7, background: 'var(--card-bg)', color: 'var(--ink)' }}
          />
        </div>
      </section>

      {erreur && <p role="alert" className="section-error">{erreur}</p>}

      <div className="card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Ménage</th>
              <th>Région</th>
              <th>Produit</th>
              <th>Constat</th>
              <th>Satisfaction</th>
              <th>Décision SAV</th>
              <th>Fiche</th>
            </tr>
          </thead>
          <tbody>
            {suivisAffiches.map((fiche) => (
              <tr
                key={fiche.id}
                onClick={() => setSelection(fiche)}
                style={{ cursor: 'pointer' }}
              >
                <td>{formaterDate(fiche.date_suivi)}</td>
                <td>
                  <strong>{fiche.menage.nom}</strong>
                  <span className="cell-secondary" style={{ display: 'block', fontSize: 12 }}>
                    {fiche.menage.numero_serie ?? fiche.menage.identifiant_saisi}
                  </span>
                </td>
                <td>{fiche.menage.region ?? '—'}</td>
                <td className="mono">{fiche.produit.numero_serie ?? '—'}</td>
                <td>
                  <Badge tone={fiche.categorie_suivi === 'incident' ? 'red' : 'green'}>
                    {fiche.categorie_suivi === 'incident' ? 'Incident' : 'Utilisation'}
                  </Badge>
                  <span className="cell-secondary" style={{ display: 'block', fontSize: 12 }}>
                    {constat(fiche)}
                  </span>
                </td>
                <td><Etoiles note={fiche.satisfaction_etoiles} /></td>
                <td>
                  {fiche.mouvements_sav.length
                    ? fiche.mouvements_sav.map((m) => (m.type === 'RETOUR' ? 'Retour' : 'Rebut')).join(', ')
                    : '—'}
                </td>
                <td>
                  <button
                    type="button"
                    className="btn"
                    onClick={(event) => {
                      event.stopPropagation();
                      setSelection(fiche);
                    }}
                  >
                    Voir la fiche
                  </button>
                </td>
              </tr>
            ))}
            {!chargement && suivisAffiches.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-cell">
                  {suivis.length === 0
                    ? 'Aucun suivi d’usage enregistré pour les ménages de vos projets.'
                    : 'Aucun suivi d’usage ne correspond aux filtres.'}
                </td>
              </tr>
            )}
            {chargement && suivisAffiches.length === 0 && (
              <tr><td colSpan={8} className="empty-cell">Chargement des suivis d’usage…</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {selection && (
        <Modal
          title={`Fiche de suivi d’usage — ${selection.menage.nom}`}
          onClose={() => setSelection(null)}
          size="wide"
        >
          <div style={{ display: 'grid', gap: 16, fontSize: 14 }}>
            <section>
              <h3 style={{ margin: '0 0 8px' }}>Suivi</h3>
              <Champs
                lignes={[
                  ['Date du suivi', formaterDate(selection.date_suivi)],
                  ['Enregistré le', formaterDate(selection.date_creation)],
                  [
                    'Constat',
                    <>
                      <Badge tone={selection.categorie_suivi === 'incident' ? 'red' : 'green'}>
                        {selection.categorie_suivi === 'incident' ? 'Incident' : 'Utilisation'}
                      </Badge>{' '}
                      {constat(selection)}
                    </>,
                  ],
                  ['Sensibilisation', selection.sensibilisation_realisee ? 'Réalisée' : 'Non réalisée'],
                  [
                    'Satisfaction client',
                    <><Etoiles note={selection.satisfaction_etoiles} /> ({selection.satisfaction_etoiles}/5)</>,
                  ],
                  [
                    'Position GPS',
                    `${selection.latitude.toFixed(6)}, ${selection.longitude.toFixed(6)}`,
                  ],
                ]}
              />
            </section>

            <section>
              <h3 style={{ margin: '0 0 8px' }}>Ménage bénéficiaire</h3>
              <Champs
                lignes={[
                  ['Nom du chef de ménage', selection.menage.nom],
                  ['N° de série ménage', selection.menage.numero_serie ?? selection.menage.identifiant_saisi],
                  ['Téléphone', selection.menage.telephone],
                  ['Région', selection.menage.region],
                  ['Commune', selection.menage.commune],
                  ['Fokontany', selection.menage.fokontany],
                  ['Projet', selection.menage.projet],
                ]}
              />
            </section>

            <section>
              <h3 style={{ margin: '0 0 8px' }}>Produit et garantie</h3>
              <Champs
                lignes={[
                  ['N° de série produit', selection.produit.numero_serie],
                  ['Modèle', selection.produit.modele],
                  ['Statut du stock', selection.produit.statut_stock],
                  [
                    'Garantie',
                    selection.garantie ? (
                      <>
                        <Badge tone={selection.garantie.statut === 'actif' ? 'green' : 'amber'}>
                          {selection.garantie.statut === 'actif'
                            ? 'Active'
                            : selection.garantie.statut === 'desactivee'
                              ? 'Désactivée'
                              : 'Expirée'}
                        </Badge>{' '}
                        {selection.garantie.statut === 'desactivee'
                          ? `produit ${selection.garantie.motif_desactivation === 'rebut' ? 'rebuté' : 'retourné'}`
                          : `${Math.round(selection.garantie.pourcentage_restant)} % restant`}
                      </>
                    ) : (
                      'Aucune garantie activée'
                    ),
                  ],
                  ...(selection.garantie
                    ? ([
                        ['Activée le', formaterDate(selection.garantie.date_activation, false)],
                        ['Expire le', formaterDate(selection.garantie.date_expiration, false)],
                      ] as Array<[string, ReactNode]>)
                    : []),
                ]}
              />
            </section>

            <section>
              <h3 style={{ margin: '0 0 8px' }}>Décision SAV (retour / rebut)</h3>
              {selection.mouvements_sav.length === 0 ? (
                <p style={{ margin: 0 }}>Aucun retour ni rebut enregistré pour ce produit.</p>
              ) : (
                <table>
                  <thead>
                    <tr><th>Décision</th><th>Date</th><th>Motif</th><th>Entrepôt</th><th>Région</th></tr>
                  </thead>
                  <tbody>
                    {selection.mouvements_sav.map((m, index) => (
                      <tr key={`${m.type}-${m.date}-${index}`}>
                        <td>
                          <Badge tone={m.type === 'RETOUR' ? 'amber' : 'red'}>
                            {m.type === 'RETOUR' ? 'Retour' : 'Rebut'}
                          </Badge>
                        </td>
                        <td>{formaterDate(m.date)}</td>
                        <td>{m.motif}</td>
                        <td>{m.entrepot ?? '—'}</td>
                        <td>{m.region ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section>
              <h3 style={{ margin: '0 0 8px' }}>Agent terrain</h3>
              <Champs lignes={[['Nom', selection.agent.nom], ['Téléphone', selection.agent.telephone]]} />
            </section>
          </div>
        </Modal>
      )}
    </WorkspaceLayout>
  );
}
