import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import {
  creerEntrepot,
  listerEntrepots,
  listerLotsEntrepotDefaut,
  mettreAJourEntrepot,
  type EntrepotDto,
  type LotDisponibleDto,
} from '../services/entrepots.api';
import {
  listEnterprises,
  type OrganisationDto,
} from '../services/entreprises.service';

export default function EntrepotsPage() {
  const [entrepots, setEntrepots] = useState<EntrepotDto[]>([]);
  const [lots, setLots] = useState<LotDisponibleDto[]>([]);
  const [entreprises, setEntreprises] = useState<OrganisationDto[]>([]);
  const [nom, setNom] = useState('');
  const [code, setCode] = useState('');
  const [adresse, setAdresse] = useState('');
  const [description, setDescription] = useState('');
  const [entrepriseIds, setEntrepriseIds] = useState<string[]>([]);
  const [lotsSelectionnes, setLotsSelectionnes] = useState<string[]>([]);
  const [rechercheLot, setRechercheLot] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [entrepotEdition, setEntrepotEdition] = useState<EntrepotDto | null>(
    null,
  );
  const [lotsAjout, setLotsAjout] = useState<string[]>([]);
  const [rechercheLotAjout, setRechercheLotAjout] = useState('');
  const [savingEdition, setSavingEdition] = useState(false);

  const charger = useCallback(async () => {
    const [entrepotsCharges, lotsCharges, entreprisesChargees] =
      await Promise.all([
        listerEntrepots(),
        listerLotsEntrepotDefaut(),
        listEnterprises(),
      ]);
    return {
      entrepots: entrepotsCharges,
      lots: lotsCharges,
      entreprises: entreprisesChargees.data,
    };
  }, []);

  const actualiser = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const donnees = await charger();
      setEntrepots(donnees.entrepots);
      setLots(donnees.lots);
      setEntreprises(donnees.entreprises);
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : 'Chargement des entrepôts impossible.',
      );
    } finally {
      setLoading(false);
    }
  }, [charger]);

  useEffect(() => {
    let active = true;
    void charger()
      .then((donnees) => {
        if (!active) return;
        setEntrepots(donnees.entrepots);
        setLots(donnees.lots);
        setEntreprises(donnees.entreprises);
      })
      .catch((e: unknown) => {
        if (active) {
          setError(
            e instanceof Error
              ? e.message
              : 'Chargement des entrepôts impossible.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [charger]);

  const lotsFiltres = useMemo(() => {
    const filtre = rechercheLot.trim().toLocaleLowerCase();
    return lots.filter((lot) =>
      lot.numero_lot.toLocaleLowerCase().includes(filtre),
    );
  }, [lots, rechercheLot]);

  const resumeLots = useMemo(
    () =>
      lots
        .filter((lot) => lotsSelectionnes.includes(lot.numero_lot))
        .reduce(
          (resume, lot) => ({
            produits: resume.produits + lot.nombre_produits,
            unites: resume.unites + lot.unites,
          }),
          { produits: 0, unites: 0 },
        ),
    [lots, lotsSelectionnes],
  );

  const lotsFiltresAjout = useMemo(() => {
    const filtre = rechercheLotAjout.trim().toLocaleLowerCase();
    return lots.filter((lot) =>
      lot.numero_lot.toLocaleLowerCase().includes(filtre),
    );
  }, [lots, rechercheLotAjout]);

  const resumeLotsAjout = useMemo(
    () =>
      lots
        .filter((lot) => lotsAjout.includes(lot.numero_lot))
        .reduce(
          (resume, lot) => ({
            produits: resume.produits + lot.nombre_produits,
            unites: resume.unites + lot.unites,
          }),
          { produits: 0, unites: 0 },
        ),
    [lots, lotsAjout],
  );

  const ouvrirEdition = (entrepot: EntrepotDto) => {
    setEntrepotEdition(entrepot);
    setLotsAjout([]);
    setRechercheLotAjout('');
    setError('');
    setSuccess('');
  };

  const affecterLots = async () => {
    if (!entrepotEdition) return;
    setError('');
    setSuccess('');
    if (lotsAjout.length === 0) {
      setError('Sélectionnez au moins un lot à rattacher à cet entrepôt.');
      return;
    }

    setSavingEdition(true);
    try {
      await mettreAJourEntrepot(entrepotEdition.id, {
        lots: lotsAjout,
        lotIds: lots
          .filter(
            (lot) => lotsAjout.includes(lot.numero_lot) && Boolean(lot.id),
          )
          .map((lot) => lot.id as string),
      });
      setSuccess(
        `Lots rattachés à « ${entrepotEdition.nom} » : produits déplacés et entrepôt synchronisé avec Dolibarr.`,
      );
      setEntrepotEdition(null);
      setLotsAjout([]);
      setRechercheLotAjout('');
      await actualiser();
    } catch (e: unknown) {
      setError(
        e instanceof Error
          ? e.message
          : 'Le rattachement des lots a échoué.',
      );
    } finally {
      setSavingEdition(false);
    }
  };

  const soumettre = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!entrepriseIds.length) {
      setError('Sélectionnez au moins une entreprise.');
      return;
    }

    setSaving(true);
    try {
      await creerEntrepot({
        nom: nom.trim(),
        ...(code.trim() ? { code: code.trim() } : {}),
        ...(adresse.trim() ? { adresse: adresse.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        entrepriseIds,
        lots: lotsSelectionnes,
        lotIds: lots
          .filter(
            (lot) =>
              lotsSelectionnes.includes(lot.numero_lot) && Boolean(lot.id),
          )
          .map((lot) => lot.id as string),
      });
      setSuccess('Entrepôt créé et affectations de stock synchronisées avec Dolibarr.');
      setNom('');
      setCode('');
      setAdresse('');
      setDescription('');
      setEntrepriseIds([]);
      setLotsSelectionnes([]);
      setRechercheLot('');
      await actualiser();
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : 'La création de l’entrepôt a échoué.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceLayout basePath="/admin" tag="· PHAOS — Gestion des entrepôts">
      <header className="page-heading">
        <div>
          <h1>ENTREPÔTS</h1>
          <p className="sub">
            Créez un dépôt, associez les entreprises et affectez les lots
            disponibles depuis l’entrepôt par défaut.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => void actualiser()} disabled={loading}>
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      {error && <div role="alert" className="section-error">{error}</div>}
      {success && <div role="status" className="card" style={{ padding: 12, marginBottom: 16, borderColor: 'var(--green, #258653)' }}>{success}</div>}

      <form className="card" onSubmit={(event) => void soumettre(event)} style={{ padding: 20, marginBottom: 24 }}>
        <h2>Créer un entrepôt</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <label className="field">
            Nom de l’entrepôt *
            <input required minLength={2} maxLength={200} value={nom} onChange={(event) => setNom(event.target.value)} />
          </label>
          <label className="field">
            Code / Référence
            <input maxLength={20} value={code} onChange={(event) => setCode(event.target.value)} placeholder="Généré automatiquement si vide" />
          </label>
          <label className="field">
            Adresse / Localisation
            <input maxLength={255} value={adresse} onChange={(event) => setAdresse(event.target.value)} placeholder="Ville, quartier ou adresse" />
          </label>
          <label className="field">
            Description / Notes
            <textarea maxLength={5000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginTop: 16 }}>
          <label className="field">
            Entreprises liées * — sélection multiple
            <select
              multiple
              required
              size={6}
              value={entrepriseIds}
              onChange={(event) => setEntrepriseIds(Array.from(event.currentTarget.selectedOptions, (option) => option.value))}
            >
              {entreprises.map((entreprise) => (
                <option key={entreprise.id} value={entreprise.id}>{entreprise.name}</option>
              ))}
            </select>
          </label>
          <div className="field">
            Lots à affecter — facultatif
            <input
              type="search"
              value={rechercheLot}
              onChange={(event) => setRechercheLot(event.target.value)}
              placeholder="Rechercher un numéro de lot"
              aria-label="Rechercher un numéro de lot"
            />
            <select
              multiple
              size={6}
              value={lotsSelectionnes}
              onChange={(event) => setLotsSelectionnes(Array.from(event.currentTarget.selectedOptions, (option) => option.value))}
              aria-label="Lots disponibles dans l’entrepôt par défaut"
            >
              {lotsFiltres.map((lot) => (
                <option key={lot.numero_lot} value={lot.numero_lot}>
                  {lot.numero_lot}
                  {lot.regroupement ? ` — ${lot.regroupement}` : ''} —{' '}
                  {lot.nombre_produits} produit(s), {lot.unites} unité(s)
                </option>
              ))}
            </select>
            {lotsFiltres.length === 0 && <small className="sub">Aucun lot disponible correspondant.</small>}
          </div>
        </div>

        <div className="card" aria-live="polite" style={{ padding: 14, marginTop: 16 }}>
          <strong>Récapitulatif des affectations</strong>
          <p className="sub" style={{ marginBottom: 0 }}>
            {lotsSelectionnes.length} lot(s) · {resumeLots.produits} produit(s) · {resumeLots.unites} unité(s)
            <br />
            L’entrepôt par défaut sera décrémenté et le nouvel entrepôt crédité avant confirmation.
          </p>
        </div>

        <button type="submit" className="btn primary" disabled={saving || loading || entreprises.length === 0}>
          {saving ? 'Création et synchronisation…' : 'Créer l’entrepôt'}
        </button>
        {entreprises.length === 0 && !loading && (
          <p className="sub">Aucune entreprise active n’est disponible. Une entreprise est requise.</p>
        )}
      </form>

      <section className="card" style={{ padding: 20, overflowX: 'auto' }}>
        <h2>Entrepôts enregistrés</h2>
        {entrepots.length === 0 ? (
          <p className="sub">{loading ? 'Chargement…' : 'Aucun entrepôt enregistré.'}</p>
        ) : (
          <table className="table" style={{ width: '100%' }}>
            <thead>
              <tr><th>Nom</th><th>Code</th><th>Entreprises</th><th>Stock (unités)</th><th>Dolibarr</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {entrepots.map((entrepot) => (
                <tr key={entrepot.id}>
                  <td>{entrepot.nom}{entrepot.is_default ? ' · Par défaut' : ''}</td>
                  <td><code>{entrepot.code}</code></td>
                  <td>{entrepot.organizations?.map((organisation) => organisation.name).join(', ') || '—'}</td>
                  <td>{entrepot.stock_disponible}</td>
                  <td>{entrepot.dolibarr_warehouse_id || '—'}</td>
                  <td>
                    {entrepot.is_default ? (
                      <span className="sub">—</span>
                    ) : (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => ouvrirEdition(entrepot)}
                        disabled={savingEdition || loading}
                      >
                        Affecter des lots
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {entrepotEdition && (
        <section
          className="card"
          style={{ padding: 20, marginTop: 24 }}
          aria-label={`Rattacher des lots à ${entrepotEdition.nom}`}
        >
          <h2>Rattacher des lots à « {entrepotEdition.nom} »</h2>
          <p className="sub">
            Les produits des lots sélectionnés seront déplacés depuis l’entrepôt
            par défaut vers cet entrepôt, puis l’entrepôt sera synchronisé dans
            Dolibarr.
          </p>
          <div style={{ display: 'grid', gap: 16 }}>
            <label className="field">
              Rechercher un lot
              <input
                type="search"
                value={rechercheLotAjout}
                onChange={(event) => setRechercheLotAjout(event.target.value)}
                placeholder="Numéro de lot"
              />
            </label>
            <label className="field">
              Lots disponibles dans l’entrepôt par défaut
              <select
                multiple
                size={6}
                value={lotsAjout}
                onChange={(event) =>
                  setLotsAjout(
                    Array.from(
                      event.currentTarget.selectedOptions,
                      (option) => option.value,
                    ),
                  )
                }
              >
                {lotsFiltresAjout.map((lot) => (
                  <option key={lot.numero_lot} value={lot.numero_lot}>
                    {lot.numero_lot}
                    {lot.regroupement ? ` — ${lot.regroupement}` : ''} —{' '}
                    {lot.nombre_produits} produit(s), {lot.unites} unité(s)
                  </option>
                ))}
              </select>
              {lotsFiltresAjout.length === 0 && (
                <small className="sub">
                  Aucun lot disponible correspondant.
                </small>
              )}
            </label>
          </div>
          <div className="card" aria-live="polite" style={{ padding: 14 }}>
            <strong>Récapitulatif</strong>
            <p className="sub" style={{ marginBottom: 0 }}>
              {lotsAjout.length} lot(s) · {resumeLotsAjout.produits} produit(s) ·{' '}
              {resumeLotsAjout.unites} unité(s)
            </p>
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <button
              type="button"
              className="btn primary"
              onClick={() => void affecterLots()}
              disabled={savingEdition || lotsAjout.length === 0}
            >
              {savingEdition
                ? 'Rattachement et synchronisation…'
                : 'Rattacher et synchroniser'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setEntrepotEdition(null)}
              disabled={savingEdition}
            >
              Annuler
            </button>
          </div>
        </section>
      )}
    </WorkspaceLayout>
  );
}
