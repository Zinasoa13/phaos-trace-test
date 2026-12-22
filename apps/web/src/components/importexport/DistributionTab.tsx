import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  distributionsApi,
  type CanalDistribution,
  type DistributionItem,
  type MenageDistributionOption,
  type ProduitDistributionOption,
  type ProjetDistributionOption,
  type StatutPaiementDistribution,
} from '../../services/distributions.api';
import KpiCard from '../ui/KpiCard';

function formaterMontant(valeur: number | null): string {
  if (valeur === null || valeur === undefined) return '—';
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'MGA', maximumFractionDigits: 0 }).format(valeur);
}

export default function DistributionTab() {
  const [distributions, setDistributions] = useState<DistributionItem[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [canal, setCanal] = useState<'TOUS' | 'gratuit' | 'subventionne'>('TOUS');
  const [recherche, setRecherche] = useState('');

  const [projets, setProjets] = useState<ProjetDistributionOption[]>([]);
  const [menages, setMenages] = useState<MenageDistributionOption[]>([]);
  const [produitsDisponibles, setProduitsDisponibles] = useState<ProduitDistributionOption[]>([]);
  const [projetFormId, setProjetFormId] = useState('');
  const [menageFormId, setMenageFormId] = useState('');
  const [canalForm, setCanalForm] = useState<CanalDistribution>('gratuit');
  const [produitFormIds, setProduitFormIds] = useState<string[]>([]);
  const [prix, setPrix] = useState('');
  const [statutPaiement, setStatutPaiement] = useState<Extract<StatutPaiementDistribution, 'en_attente' | 'paye'>>('paye');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [precision, setPrecision] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [produitsLoading, setProduitsLoading] = useState(true);
  const [menagesLoading, setMenagesLoading] = useState(false);
  const [positionEnCours, setPositionEnCours] = useState(false);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [formErreur, setFormErreur] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const fichierPhotosRef = useRef<HTMLInputElement>(null);

  const charger = useCallback(async () => {
    setChargement(true);
    try {
      const data = await distributionsApi.lister(canal === 'TOUS' ? undefined : { canal });
      setDistributions(data);
      setErreur('');
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible de charger les distributions.');
    } finally {
      setChargement(false);
    }
  }, [canal]);

  useEffect(() => { void charger(); }, [charger]);

  useEffect(() => {
    let actif = true;
    setOptionsLoading(true);
    distributionsApi
      .listerProjetsDisponibles()
      .then((liste) => {
        if (!actif) return;
        setProjets(liste);
      })
      .catch((e: unknown) => {
        if (actif) {
          setFormErreur(
            e instanceof Error
              ? e.message
              : 'Impossible de charger les projets disponibles.',
          );
        }
      })
      .finally(() => {
        if (actif) setOptionsLoading(false);
      });
    return () => { actif = false; };
  }, []);

  const chargerProduitsDisponibles = useCallback(async () => {
    setProduitsLoading(true);
    try {
      const liste = await distributionsApi.listerProduitsDisponibles();
      setProduitsDisponibles(liste);
      setProduitFormIds((precedents) =>
        precedents.filter((id) => liste.some((produit) => produit.id === id)),
      );
    } catch (e) {
      setProduitsDisponibles([]);
      setFormErreur(e instanceof Error ? e.message : 'Impossible de charger les produits disponibles.');
    } finally {
      setProduitsLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerProduitsDisponibles();
  }, [chargerProduitsDisponibles]);

  useEffect(() => {
    let actif = true;
    if (!projetFormId) {
      setMenages([]);
      setMenageFormId('');
      return () => { actif = false; };
    }
    setMenages([]);
    setMenageFormId('');
    setMenagesLoading(true);
    distributionsApi
      .listerMenagesDisponibles(projetFormId)
      .then((liste) => {
        if (!actif) return;
        setMenages(liste);
        setMenageFormId((precedent) =>
          liste.some((menage) => menage.id === precedent) ? precedent : '',
        );
      })
      .catch((e: unknown) => {
        if (actif) {
          setMenages([]);
          setFormErreur(
            e instanceof Error
              ? e.message
              : 'Impossible de charger les ménages disponibles.',
          );
        }
      })
      .finally(() => {
        if (actif) setMenagesLoading(false);
      });
    return () => { actif = false; };
  }, [projetFormId]);

  const filtrees = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return distributions;
    return distributions.filter((item) =>
      [item.beneficiaire, item.nom_projet, item.region, item.commune, item.district, item.produit?.numero_serie]
        .filter(Boolean)
        .some((valeur) => String(valeur).toLowerCase().includes(q)),
    );
  }, [distributions, recherche]);

  const compteurs = useMemo(() => ({
    total: distributions.length,
    gratuites: distributions.filter((item) => item.canal === 'gratuit').length,
    subventionnees: distributions.filter((item) => item.canal === 'subventionne').length,
    preuves: distributions.reduce((total, item) => total + (item.piecesPreuve?.length ?? 0), 0),
  }), [distributions]);

  const projetSelectionne = projets.find((projet) => projet.id === projetFormId) ?? null;
  const menageSelectionne = menages.find((menage) => menage.id === menageFormId) ?? null;

  function reinitialiserFormulaire() {
    setMenageFormId('');
    setProduitFormIds([]);
    setPrix('');
    setStatutPaiement('paye');
    setLatitude('');
    setLongitude('');
    setPrecision('');
    setPhotos([]);
    if (fichierPhotosRef.current) fichierPhotosRef.current.value = '';
  }

  function utiliserPosition() {
    setFormErreur('');
    if (!navigator.geolocation) {
      setFormErreur('La géolocalisation n’est pas disponible dans ce navigateur.');
      return;
    }
    setPositionEnCours(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setPrecision(
          Number.isFinite(position.coords.accuracy)
            ? String(Math.round(position.coords.accuracy))
            : '',
        );
        setPositionEnCours(false);
      },
      (erreurPosition) => {
        setFormErreur(
          erreurPosition.message ||
            'Impossible de récupérer la position GPS.',
        );
        setPositionEnCours(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function soumettre(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormErreur('');
    setFormMessage('');

    if (!projetFormId) {
      setFormErreur('Sélectionnez un projet.');
      return;
    }
    if (!menageFormId) {
      setFormErreur('Sélectionnez un ménage bénéficiaire.');
      return;
    }
    if (produitFormIds.length === 0) {
      setFormErreur('Sélectionnez au moins un produit conforme disponible en stock.');
      return;
    }
    const latitudeNombre = Number(latitude.replace(',', '.'));
    const longitudeNombre = Number(longitude.replace(',', '.'));
    if (
      !latitude.trim() ||
      !longitude.trim() ||
      !Number.isFinite(latitudeNombre) ||
      !Number.isFinite(longitudeNombre)
    ) {
      setFormErreur('Renseignez des coordonnées GPS valides (ou utilisez la position actuelle).');
      return;
    }
    if (photos.length === 0) {
      setFormErreur('Ajoutez au moins une photo justificative.');
      return;
    }
    let prixNombre: number | undefined;
    if (canalForm === 'subventionne') {
      prixNombre = Number(prix.replace(',', '.'));
      if (!prix.trim() || !Number.isFinite(prixNombre) || prixNombre <= 0) {
        setFormErreur('Saisissez un prix convenu valide pour une distribution subventionnée.');
        return;
      }
    }

    setEnvoiEnCours(true);
    let nombreEnregistrees = 0;
    const produitsAEnregistrer = [...produitFormIds];
    try {
      for (const produitId of produitsAEnregistrer) {
        await distributionsApi.creer({
          projet_id: projetFormId,
          menage_id: menageFormId,
          produit_id: produitId,
          canal: canalForm,
          ...(canalForm === 'subventionne' && prixNombre !== undefined
            ? { prix: prixNombre, statut_paiement: statutPaiement }
            : { statut_paiement: 'non_applicable' }),
          latitude: latitudeNombre,
          longitude: longitudeNombre,
          ...(precision.trim()
            ? { precision_gps: Number(precision.replace(',', '.')) }
            : {}),
          date_capture_appareil: new Date().toISOString(),
          photos,
        });
        nombreEnregistrees += 1;
      }
      setFormMessage(
        `${nombreEnregistrees} distribution(s) enregistrée(s) pour ${menageSelectionne?.nom_complet ?? 'le ménage sélectionné'}. Les produits et leurs QR codes sont passés au statut « distribué ».`,
      );
      reinitialiserFormulaire();
      await charger();
      await chargerProduitsDisponibles();
    } catch (e) {
      setProduitFormIds(produitsAEnregistrer.slice(nombreEnregistrees));
      setFormErreur(nombreEnregistrees > 0
        ? `${nombreEnregistrees} distribution(s) enregistrée(s); les suivantes ont échoué. ${e instanceof Error ? e.message : 'Impossible d’enregistrer la distribution.'}`
        : e instanceof Error ? e.message : 'Impossible d’enregistrer la distribution.');
      await charger();
      await chargerProduitsDisponibles();
    } finally {
      setEnvoiEnCours(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="card" style={{ padding: 20 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Nouvelle distribution</h2>
            <p className="sub" style={{ marginTop: 4 }}>
              Sélectionnez le projet et le ménage importé. Les informations du bénéficiaire,
              du projet et du ministère sont reprises automatiquement par le serveur.
            </p>
          </div>
          <button type="button" className="btn" onClick={utiliserPosition} disabled={positionEnCours}>
            {positionEnCours ? 'Localisation…' : 'Utiliser ma position GPS'}
          </button>
        </div>

        <form onSubmit={soumettre} style={{ marginTop: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <label>
              Canal *
              <select
                value={canalForm}
                onChange={(e) => { setCanalForm(e.target.value as CanalDistribution); setFormErreur(''); }}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              >
                <option value="gratuit">Distribution gratuite</option>
                <option value="subventionne">Distribution subventionnée</option>
              </select>
            </label>

            <label>
              Projet *
              <select
                value={projetFormId}
                onChange={(e) => { setProjetFormId(e.target.value); setMenageFormId(''); setMenages([]); setFormErreur(''); }}
                disabled={optionsLoading}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              >
                <option value="">— Sélectionner un projet —</option>
                {projets.map((projet) => (
                  <option key={projet.id} value={projet.id}>
                    {projet.nom}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Bénéficiaire (Ménage) *
              <select
                value={menageFormId}
                onChange={(e) => { setMenageFormId(e.target.value); setFormErreur(''); }}
                disabled={!projetFormId || menagesLoading}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              >
                <option value="">
                  {!projetFormId
                    ? '— Sélectionnez d’abord un projet —'
                    : menagesLoading
                      ? 'Chargement des ménages…'
                      : menages.length
                        ? '— Sélectionner un ménage importé —'
                        : 'Aucun ménage importé pour ce projet'}
                </option>
                {menages.map((menage) => (
                  <option key={menage.id} value={menage.id}>
                    {menage.nom_complet}
                    {menage.cin ? ` — CIN ${menage.cin}` : ''}
                    {menage.numero_serie ? ` — N° ${menage.numero_serie}` : ''}
                  </option>
                ))}
              </select>
              {menageSelectionne && (
                <div className="mt-2 rounded border border-gray-200 bg-gray-50 p-3 text-sm">
                  <strong>{menageSelectionne.nom_complet}</strong>
                  <p className="mb-0 mt-1">
                    CIN : {menageSelectionne.cin || 'Non renseignée'} · Téléphone : {menageSelectionne.telephone || 'Non renseigné'}
                  </p>
                  <p className="mb-0 mt-1">
                    Localisation : {[menageSelectionne.localite, menageSelectionne.commune, menageSelectionne.district, menageSelectionne.region]
                      .filter(Boolean)
                      .join(' · ') || 'Non renseignée'}
                  </p>
                </div>
              )}
            </label>

            <label>
              Produit conforme en stock *
              <select
                multiple
                size={Math.min(Math.max(produitsDisponibles.length, 2), 6)}
                value={produitFormIds}
                onChange={(e) => setProduitFormIds(
                  Array.from(e.currentTarget.selectedOptions, (option) => option.value),
                )}
                disabled={produitsLoading}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              >
                {produitsDisponibles.map((produit) => (
                  <option key={produit.id} value={produit.id}>
                    {produit.numero_serie} — {produit.modele}
                  </option>
                ))}
              </select>
              <small>
                {produitsLoading
                  ? 'Chargement des produits…'
                  : produitsDisponibles.length
                    ? 'Maintenez Ctrl (ou Cmd) pour sélectionner plusieurs foyers.'
                    : 'Aucun produit conforme en stock avec un QR actif.'}
              </small>
            </label>

            {canalForm === 'subventionne' && (
              <>
                <label>
                  Prix convenu (MGA) *
                  <input
                    value={prix}
                    onChange={(e) => setPrix(e.target.value)}
                    inputMode="decimal"
                    placeholder="Ex. 25000"
                    style={{ display: 'block', width: '100%', marginTop: 4 }}
                  />
                </label>
                <label>
                  Paiement *
                  <select
                    value={statutPaiement}
                    onChange={(e) => setStatutPaiement(e.target.value as 'en_attente' | 'paye')}
                    style={{ display: 'block', width: '100%', marginTop: 4 }}
                  >
                    <option value="paye">Payé / acquitté</option>
                    <option value="en_attente">En attente</option>
                  </select>
                </label>
              </>
            )}

            <label>
              Latitude *
              <input
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                inputMode="decimal"
                placeholder="-18.879190"
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              />
            </label>
            <label>
              Longitude *
              <input
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                inputMode="decimal"
                placeholder="47.507905"
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              />
            </label>
            <label>
              Précision GPS (m)
              <input
                value={precision}
                onChange={(e) => setPrecision(e.target.value)}
                inputMode="decimal"
                placeholder="Optionnel"
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              />
            </label>

            <label>
              Photos justificatives * ({photos.length})
              <input
                ref={fichierPhotosRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                multiple
                onChange={(e) => setPhotos(Array.from(e.target.files ?? []))}
                style={{ display: 'block', width: '100%', marginTop: 4 }}
              />
            </label>
          </div>

          {projetSelectionne && (
            <p className="sub" style={{ marginTop: 12, marginBottom: 0 }}>
              Ministère : <strong>
                {projetSelectionne.bailleur?.name ||
                  projetSelectionne.nom_bailleur ||
                  projetSelectionne.ministere?.name ||
                  projetSelectionne.nom_ministere ||
                  'non renseigné'}
              </strong>
              {projetSelectionne.regions.length ? (
                <> — Régions : {projetSelectionne.regions.join(', ')}</>
              ) : null}
              {menageSelectionne ? (
                <> — Ménage : <strong>{menageSelectionne.nom_complet}</strong>
                  {menageSelectionne.commune || menageSelectionne.district || menageSelectionne.region
                    ? ` (${[menageSelectionne.commune, menageSelectionne.district, menageSelectionne.region].filter(Boolean).join(' · ')})`
                    : ''}
                </>
              ) : null}
            </p>
          )}

          {formErreur && <p role="alert" style={{ color: 'var(--danger-text)', marginBottom: 0 }}>{formErreur}</p>}
          {formMessage && <p role="status" style={{ color: 'var(--success-text)', marginBottom: 0 }}>{formMessage}</p>}

          <div style={{ marginTop: 14 }}>
            <button type="submit" className="btn" disabled={envoiEnCours || optionsLoading}>
              {envoiEnCours ? 'Enregistrement…' : 'Enregistrer la distribution'}
            </button>
          </div>
        </form>
      </section>

      <section className="grid g4">
        <KpiCard label="Distributions" value={compteurs.total} color="blue" note="Mouvements enregistrés" />
        <KpiCard label="Gratuites" value={compteurs.gratuites} color="green" note="Canal social / ONG" />
        <KpiCard label="Subventionnées" value={compteurs.subventionnees} color="orange" note="Canal projet / programme" />
        <KpiCard label="Preuves" value={compteurs.preuves} color="red" note="Photos et justificatifs" />
      </section>

      <section className="card" style={{ padding: 20 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Distribution terrain</h2>
            <p className="sub" style={{ marginTop: 4 }}>
              Bénéficiaires, points de distribution, preuves et statuts de paiement issus des saisies mobiles.
            </p>
          </div>
          <button className="btn" onClick={() => void charger()} disabled={chargement}>
            {chargement ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher (bénéficiaire, projet, région, série)…"
            style={{ maxWidth: 340 }}
          />
          <select value={canal} onChange={(e) => setCanal(e.target.value as typeof canal)}>
            <option value="TOUS">Tous les canaux</option>
            <option value="gratuit">Distribution gratuite</option>
            <option value="subventionne">Distribution subventionnée</option>
          </select>
        </div>

        {erreur && <p role="alert" className="section-error mt-3">{erreur}</p>}

        <div style={{ overflowX: 'auto', marginTop: 14 }}>
          <table>
            <thead>
              <tr>
                <th>Date</th><th>Canal</th><th>Produit</th><th>Bénéficiaire</th><th>Projet</th>
                <th>Localisation</th><th>Montant</th><th>Paiement</th><th>Preuves</th>
              </tr>
            </thead>
            <tbody>
              {filtrees.map((item) => (
                <tr key={item.id}>
                  <td>{new Date(item.date_distribution).toLocaleString('fr-FR')}</td>
                  <td><span className={`status-pill ${item.canal === 'gratuit' ? 'green' : 'blue'}`}>{item.canal === 'gratuit' ? 'Gratuite' : 'Subventionnée'}</span></td>
                  <td className="mono">{item.produit?.numero_serie || '—'}</td>
                  <td>{`${item.prenom_beneficiaire} ${item.nom_beneficiaire}`.trim() || item.beneficiaire}</td>
                  <td>{item.nom_projet || '—'}<br /><small className="sub">{item.type_projet}</small></td>
                  <td>{[item.commune, item.district, item.region].filter(Boolean).join(' · ')}</td>
                  <td>{formaterMontant(item.prix)}</td>
                  <td>{item.statut_paiement === 'paye' ? 'Payé' : item.statut_paiement === 'en_attente' ? 'En attente' : 'N/A'}</td>
                  <td>{item.piecesPreuve?.length ? `${item.piecesPreuve.length} photo(s)` : '—'}</td>
                </tr>
              ))}
              {!filtrees.length && (
                <tr><td colSpan={9} className="empty-cell">{chargement ? 'Chargement des distributions…' : 'Aucune distribution enregistrée.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
