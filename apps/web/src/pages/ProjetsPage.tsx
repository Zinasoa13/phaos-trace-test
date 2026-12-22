import { useCallback, useEffect, useState, type FormEvent } from 'react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import { useAuthStore } from '../store/auth.store';
import Modal from '../components/ui/Modal';
import DistributionCountdownBadge from '../components/common/DistributionCountdownBadge';
import { REGIONS_MADAGASCAR, type RegionMadagascar } from '../constants/regions-madagascar';
import {
  creerProjet,
  listerInstitutions,
  listerProjets,
  listerRegions,
  modifierProjet,
  supprimerProjet,
  type InstitutionOption,
  type Projet,
  type ProjetPayload,
} from '../services/projets.api';

const formulaireVide: ProjetPayload = {
  titre: '',
  description: '',
  regions: [],
  bailleurMinistereId: '',
  ministere_id: '',
  nom_ministere: '',
  bailleur_id: '',
  nom_bailleur: '',
  date_distribution_prevue: '',
  date_debut_distribution: '',
  date_fin_distribution: '',
};

const inputStyle = { width: '100%' } as const;

const formaterDate = (valeur: string | null): string =>
  valeur ? new Date(valeur).toLocaleDateString('fr-FR') : '—';

export default function ProjetsPage() {
  // Vue Ministère : mêmes informations que le Superadmin, limitées à ses
  // projets (filtrage côté API) et sans création / modification / suppression.
  const lectureSeule = useAuthStore((state) => state.role)?.toUpperCase() === 'MINISTERE';
  const [projets, setProjets] = useState<Projet[]>([]);
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [regions, setRegions] = useState<RegionMadagascar[]>([...REGIONS_MADAGASCAR]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOuvert, setModalOuvert] = useState(false);
  const [editionId, setEditionId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjetPayload>(formulaireVide);
  const [quotasParRegion, setQuotasParRegion] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [suppressionId, setSuppressionId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projetsChargees, regionsChargees, institutionsChargees] = await Promise.all([
        listerProjets(),
        listerRegions().catch(() => [] as RegionMadagascar[]),
        lectureSeule
          ? Promise.resolve([] as InstitutionOption[])
          : listerInstitutions().catch(() => [] as InstitutionOption[]),
      ]);
      setProjets(projetsChargees);
      setInstitutions(institutionsChargees);
      if (regionsChargees.length > 0) {
        setRegions(regionsChargees);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement des projets impossible.');
    } finally {
      setLoading(false);
    }
  }, [lectureSeule]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const maj = <K extends keyof ProjetPayload>(cle: K, valeur: ProjetPayload[K]) => {
    setForm((precedent) => ({ ...precedent, [cle]: valeur }));
  };

  const basculerRegion = (nom: string) => {
    const dejaSelectionnee = form.regions.includes(nom);
    setForm((precedent) => ({
      ...precedent,
      regions: dejaSelectionnee
        ? precedent.regions.filter((region) => region !== nom)
        : [...precedent.regions, nom],
    }));
    setQuotasParRegion((precedent) => {
      if (dejaSelectionnee) {
        const copie = { ...precedent };
        delete copie[nom];
        return copie;
      }
      return { ...precedent, [nom]: precedent[nom] ?? '' };
    });
  };

  const majQuotaRegion = (nom: string, valeur: string) => {
    setQuotasParRegion((precedent) => ({ ...precedent, [nom]: valeur }));
  };

  const totalQuotasCibles = form.regions.reduce((somme, region) => {
    const n = Number(quotasParRegion[region]);
    return Number.isFinite(n) && n > 0 ? somme + Math.floor(n) : somme;
  }, 0);

  const ouvrirCreation = () => {
    setEditionId(null);
    setForm(formulaireVide);
    setQuotasParRegion({});
    setFormError('');
    setModalOuvert(true);
  };

  const ouvrirEdition = (projet: Projet) => {
    const quotasInit: Record<string, string> = {};
    const regionsInit =
      projet.regionsQuotas && projet.regionsQuotas.length > 0
        ? projet.regionsQuotas.map((rq) => {
            quotasInit[rq.region] = String(rq.quota_foyers);
            return rq.region;
          })
        : [...projet.regions];

    if (Object.keys(quotasInit).length === 0) {
      for (const r of regionsInit) {
        quotasInit[r] = '';
      }
    }

    setEditionId(projet.id);
    setForm({
      titre: projet.titre,
      description: projet.description ?? '',
      regions: regionsInit,
      bailleurMinistereId: projet.bailleur_id || projet.ministere_id || '',
      ministere_id: projet.ministere_id ?? '',
      nom_ministere: projet.nom_ministere ?? '',
      bailleur_id: projet.bailleur_id ?? '',
      nom_bailleur: projet.nom_bailleur ?? '',
      date_distribution_prevue: projet.date_distribution_prevue
        ? projet.date_distribution_prevue.slice(0, 10)
        : '',
      date_debut_distribution: projet.date_debut_distribution
        ? projet.date_debut_distribution.slice(0, 10)
        : '',
      date_fin_distribution: projet.date_fin_distribution
        ? projet.date_fin_distribution.slice(0, 10)
        : '',
    });
    setQuotasParRegion(quotasInit);
    setFormError('');
    setModalOuvert(true);
  };

  const fermerModal = () => {
    setModalOuvert(false);
    setEditionId(null);
    setForm(formulaireVide);
    setQuotasParRegion({});
    setFormError('');
  };

  const construirePayload = (): ProjetPayload => {
    const regionsQuotas = form.regions.map((region) => ({
      region,
      quota_foyers: Number(quotasParRegion[region]),
    }));
    const payload: ProjetPayload = {
      titre: form.titre.trim(),
      description: (form.description ?? '').trim(),
      regions: form.regions,
      regions_quotas: regionsQuotas,
      nom_ministere: (form.nom_ministere ?? '').trim(),
      nom_bailleur: (form.nom_bailleur ?? '').trim(),
    };
    const unifiedId = form.bailleurMinistereId?.trim() || form.bailleur_id?.trim() || form.ministere_id?.trim();
    if (unifiedId) payload.bailleurMinistereId = unifiedId;
    if (form.ministere_id?.trim()) payload.ministere_id = form.ministere_id.trim();
    if (form.bailleur_id?.trim()) payload.bailleur_id = form.bailleur_id.trim();
    if (form.date_distribution_prevue?.trim()) {
      payload.date_distribution_prevue = form.date_distribution_prevue.trim();
    }
    if (form.date_debut_distribution?.trim()) {
      payload.date_debut_distribution = form.date_debut_distribution.trim();
    }
    if (form.date_fin_distribution?.trim()) {
      payload.date_fin_distribution = form.date_fin_distribution.trim();
    }
    return payload;
  };

  const soumettre = async (evenement: FormEvent<HTMLFormElement>) => {
    evenement.preventDefault();
    setFormError('');

    if (!form.titre.trim()) {
      setFormError('Le titre du projet est obligatoire.');
      return;
    }
    if (form.regions.length === 0) {
      setFormError('Sélectionnez au moins une région.');
      return;
    }
    for (const region of form.regions) {
      const brut = (quotasParRegion[region] ?? '').trim();
      const quota = Number(brut);
      if (!brut || !Number.isInteger(quota) || quota <= 0) {
        setFormError(
          `Veuillez renseigner un quota de foyers valide (> 0) pour la région ${region}.`,
        );
        return;
      }
    }
    if (
      form.date_debut_distribution &&
      form.date_fin_distribution &&
      form.date_fin_distribution < form.date_debut_distribution
    ) {
      setFormError(
        'La date de fin de distribution doit être postérieure ou égale à la date de début.',
      );
      return;
    }

    setSaving(true);
    try {
      const payload = construirePayload();
      if (editionId) {
        await modifierProjet(editionId, payload);
      } else {
        await creerProjet(payload);
      }
      fermerModal();
      await refresh();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Enregistrement du projet impossible.');
    } finally {
      setSaving(false);
    }
  };

  const supprimer = async (projet: Projet) => {
    if (!window.confirm(`Supprimer le projet « ${projet.titre} » ?`)) return;
    setSuppressionId(projet.id);
    setError('');
    try {
      await supprimerProjet(projet.id);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Suppression du projet impossible.');
    } finally {
      setSuppressionId(null);
    }
  };

  return (
    <WorkspaceLayout
      tag="· COOKTRACE — Projets"
      basePath={lectureSeule ? '/institution' : undefined}
    >
      <header className="page-heading">
        <div>
          <h1>Projets</h1>
          <p className="sub">
            {lectureSeule
              ? 'Projets portés par votre institution : régions couvertes, avancement des quotas de foyers et échéances de distribution.'
              : 'Créez un projet, sélectionnez ses régions parmi les 24 de Madagascar et rattachez-le à une distribution.'}
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
            Actualiser
          </button>
          {!lectureSeule && (
            <button type="button" className="btn primary" onClick={ouvrirCreation}>
              Créer un projet
            </button>
          )}
        </div>
      </header>

      {error && <div role="alert" className="section-error">{error}</div>}

      <section className="card table-card" aria-label="Liste des projets">
        <div className="section-heading">
          <h2>Projets ({projets.length})</h2>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Titre</th>
                <th>Régions</th>
                <th>Ministère</th>
                <th>Bailleur</th>
                <th>Distribution</th>
                <th>Fenêtre / Échéance</th>
                <th>Compte à rebours</th>
                {!lectureSeule && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {projets.map((projet) => (
                <tr key={projet.id}>
                  <td className="strong-cell">
                    {projet.titre}
                    {projet.description && <small className="cell-secondary">{projet.description}</small>}
                  </td>
                  <td title={projet.regions.join(', ')}>
                    {projet.regionsQuotas && projet.regionsQuotas.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 190 }}>
                        {projet.regionsQuotas.map((rq) => {
                          const pct =
                            rq.quota_foyers > 0
                              ? Math.min(100, Math.round((rq.foyers_distribues / rq.quota_foyers) * 100))
                              : 0;
                          return (
                            <div key={rq.id || rq.region} style={{ fontSize: 12 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                <span>{rq.region}</span>
                                <strong>
                                  {rq.foyers_distribues} / {rq.quota_foyers}
                                </strong>
                              </div>
                              <div
                                style={{
                                  height: 6,
                                  borderRadius: 999,
                                  background: 'rgba(148, 163, 184, 0.25)',
                                  overflow: 'hidden',
                                  marginTop: 2,
                                }}
                              >
                                <div
                                  style={{
                                    width: `${pct}%`,
                                    height: '100%',
                                    background: rq.quota_atteint ? '#16a34a' : '#2563eb',
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        <small className="cell-secondary">
                          Total : {projet.total_foyers_distribues ?? 0} / {projet.quota_total_foyers ?? 0} foyers
                        </small>
                      </div>
                    ) : projet.regions.length > 0 ? (
                      projet.regions.join(', ')
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{projet.nom_ministere ?? projet.ministere?.name ?? '—'}</td>
                  <td>{projet.nom_bailleur ?? projet.bailleur?.name ?? '—'}</td>
                  <td>
                    {projet.distribution
                      ? projet.distribution.nom_projet ?? projet.distribution.id
                      : projet.distribution_id ?? '—'}
                  </td>
                  <td>
                    {formaterDate(
                      projet.date_fin_distribution ?? projet.date_distribution_prevue,
                    )}
                    {projet.date_debut_distribution && (
                      <small className="cell-secondary">
                        Début : {formaterDate(projet.date_debut_distribution)}
                      </small>
                    )}
                  </td>
                  <td>
                    <DistributionCountdownBadge projet={projet} />
                  </td>
                  {!lectureSeule && (
                  <td>
                    <div className="row">
                      {(() => {
                        const quotaAtteint =
                          (projet.quota_total_foyers ?? 0) > 0 &&
                          (projet.total_foyers_distribues ?? 0) >= (projet.quota_total_foyers ?? 0);
                        return (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => ouvrirEdition(projet)}
                            disabled={quotaAtteint}
                            title={
                              quotaAtteint
                                ? 'Quota atteint : le projet ne peut plus être modifié.'
                                : undefined
                            }
                          >
                            Modifier
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        className="btn"
                        disabled={suppressionId === projet.id}
                        onClick={() => void supprimer(projet)}
                      >
                        {suppressionId === projet.id ? 'Suppression…' : 'Supprimer'}
                      </button>
                    </div>
                  </td>
                  )}
                </tr>
              ))}
              {!loading && projets.length === 0 && (
                <tr>
                  <td colSpan={lectureSeule ? 7 : 8} className="empty-cell">
                    {lectureSeule
                      ? 'Aucun projet n’est rattaché à votre institution pour le moment.'
                      : 'Aucun projet enregistré pour le moment.'}
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={lectureSeule ? 7 : 8} className="empty-cell">
                    Chargement des projets…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOuvert && !lectureSeule && (
        <Modal
          title={editionId ? 'Modifier le projet' : 'Créer un projet'}
          onClose={fermerModal}
          size="wide"
        >
          {formError && <div role="alert" className="section-error">{formError}</div>}
          <form className="form-grid" onSubmit={soumettre}>
            <label className="field form-grid-wide">
              Titre
              <input
                style={inputStyle}
                required
                maxLength={200}
                value={form.titre}
                onChange={(e) => maj('titre', e.target.value)}
                placeholder="Ex. Foyer amélioré — ANKILIZATO"
              />
            </label>

            <label className="field form-grid-wide">
              Description
              <textarea
                style={inputStyle}
                rows={3}
                value={form.description ?? ''}
                onChange={(e) => maj('description', e.target.value)}
                placeholder="Description du projet"
              />
            </label>

            <div className="form-grid-wide">
              <p className="sub" style={{ marginBottom: 8 }}>
                Régions couvertes ({form.regions.length}/24)
              </p>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                  gap: 8,
                }}
              >
                {regions.map((region) => (
                  <label
                    key={region.nom}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}
                  >
                    <input
                      type="checkbox"
                      checked={form.regions.includes(region.nom)}
                      onChange={() => basculerRegion(region.nom)}
                    />
                    <span>
                      {region.nom}
                      <small className="cell-secondary">{region.chefLieu}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {form.regions.length > 0 && (
              <div
                className="form-grid-wide"
                style={{
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: 8,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <strong>Quotas de foyers par région</strong>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>
                    Total foyers cibles du projet : {totalQuotasCibles.toLocaleString('fr-FR')}
                  </span>
                </div>
                {form.regions.map((regionNom) => (
                  <div
                    key={regionNom}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 220px',
                      gap: 12,
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{regionNom}</span>
                    <label className="field" style={{ margin: 0 }}>
                      <span style={{ fontSize: 12 }}>Quota de foyers à distribuer *</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        style={inputStyle}
                        value={quotasParRegion[regionNom] ?? ''}
                        onChange={(e) => majQuotaRegion(regionNom, e.target.value)}
                        placeholder="Ex. 2000"
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}

            <label className="field form-grid-wide">
              Ministère
              <select
                style={inputStyle}
                value={form.bailleurMinistereId || form.bailleur_id || form.ministere_id || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  const inst = institutions.find((i) => i.id === id);
                  if (!inst) {
                    setForm((precedent) => ({
                      ...precedent,
                      bailleurMinistereId: '',
                      ministere_id: '',
                      nom_ministere: '',
                      bailleur_id: '',
                      nom_bailleur: '',
                    }));
                    return;
                  }
                  if (inst.type === 'MINISTERE') {
                    setForm((precedent) => ({
                      ...precedent,
                      bailleurMinistereId: inst.id,
                      ministere_id: inst.id,
                      nom_ministere: inst.name,
                      bailleur_id: '',
                      nom_bailleur: '',
                    }));
                  } else {
                    setForm((precedent) => ({
                      ...precedent,
                      bailleurMinistereId: inst.id,
                      bailleur_id: inst.id,
                      nom_bailleur: inst.name,
                      ministere_id: '',
                      nom_ministere: '',
                    }));
                  }
                }}
              >
                <option value="">— Sélectionner un ministère —</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} [Ministère] ({inst.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              Date de début de distribution
              <input
                type="date"
                style={inputStyle}
                value={form.date_debut_distribution ?? ''}
                onChange={(e) => maj('date_debut_distribution', e.target.value)}
              />
            </label>

            <label className="field">
              Date de fin prévue de distribution
              <input
                type="date"
                style={inputStyle}
                value={form.date_fin_distribution ?? form.date_distribution_prevue ?? ''}
                onChange={(e) => {
                  maj('date_fin_distribution', e.target.value);
                  maj('date_distribution_prevue', e.target.value);
                }}
              />
            </label>

            <div className="form-actions form-grid-wide">
              <button type="button" className="btn" onClick={fermerModal}>
                Annuler
              </button>
              <button type="submit" className="btn primary" disabled={saving}>
                {saving ? 'Enregistrement…' : editionId ? 'Enregistrer' : 'Créer le projet'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </WorkspaceLayout>
  );
}
