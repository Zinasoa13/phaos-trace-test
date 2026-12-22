import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Modal from '../ui/Modal';
import {
  createEnterprise,
  genererCodeEntreprise,
  type CreateEnterpriseResponse,
} from '../../services/entreprises.service';
import {
  produitsApi,
  type LotProduitOption,
} from '../../services/produits.api';

const inputStyle = {
  width: '100%', padding: '9px 11px', border: '1px solid var(--line)',
  borderRadius: 7, color: 'var(--ink)', background: 'var(--card-bg)',
};

interface Props {
  onClose: () => void;
  onCreated: (response: CreateEnterpriseResponse) => void;
}

/** Création couplée : entreprise + synchronisation Dolibarr + responsable. */
export default function CreateEnterpriseModal({ onClose, onCreated }: Props) {
  const [nom, setNom] = useState('');
  const [formeJuridique, setFormeJuridique] = useState('SARLU');
  const [siegeSocial, setSiegeSocial] = useState('');
  const [activite, setActivite] = useState('');
  const [responsableNom, setResponsableNom] = useState('');
  const [contactResponsable, setContactResponsable] = useState('');
  const [prenomResponsable, setPrenomResponsable] = useState('');
  const [nomResponsable, setNomResponsable] = useState('');
  const [emailResponsable, setEmailResponsable] = useState('');
  const [contactResponsableCompte, setContactResponsableCompte] = useState('');
  const [adresseResponsable, setAdresseResponsable] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [lots, setLots] = useState<LotProduitOption[]>([]);
  const [lotsSelectionnes, setLotsSelectionnes] = useState<string[]>([]);
  const [lotsLoading, setLotsLoading] = useState(true);
  const [lotsError, setLotsError] = useState('');

  useEffect(() => {
    let annule = false;
    produitsApi
      .listerLots()
      .then((resultat) => {
        if (!annule) setLots(resultat);
      })
      .catch((e: unknown) => {
        if (!annule) {
          setLotsError(
            e instanceof Error
              ? e.message
              : 'Chargement des lots de produits impossible.',
          );
        }
      })
      .finally(() => {
        if (!annule) setLotsLoading(false);
      });
    return () => {
      annule = true;
    };
  }, []);

  const lotsChoisis = useMemo(
    () => lots.filter((lot) => lotsSelectionnes.includes(lot.id)),
    [lots, lotsSelectionnes],
  );

  const code = useMemo(() => genererCodeEntreprise(nom || 'ENTREPRISE'), [nom]);
  const nomCompletResponsable = `${prenomResponsable} ${nomResponsable}`.trim();
  const identifiantResponsable = useMemo(() => {
    const base = emailResponsable.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '');
    return base.length >= 3 ? base : `${base || 'responsable'}01`;
  }, [emailResponsable]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await createEnterprise({
        name: nom,
        code,
        type: 'ENTREPRISE',
        email: emailResponsable,
        address: siegeSocial,
        formeJuridique,
        activite,
        responsableNom: responsableNom || nomCompletResponsable,
        contactResponsable: contactResponsable || contactResponsableCompte,
        synchroniserDolibarr: true,
        lot_produit_ids: lotsSelectionnes,
        responsable: {
          nom_utilisateur: identifiantResponsable,
          email: emailResponsable,
          prenom: prenomResponsable,
          nom: nomResponsable,
          telephone: contactResponsableCompte || contactResponsable,
          adresse: adresseResponsable || siegeSocial,
        },
      });
      onCreated(response);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Création de l’entreprise impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Créer une entreprise et son responsable" onClose={onClose} size="wide">
      <p className="sub">L’entreprise est synchronisée avec le module Tiers Dolibarr (/thirdparties) et le compte du responsable est créé en une seule action.</p>
      {error && <div role="alert" className="section-error">{error}</div>}
      <form onSubmit={submit} className="form-grid">
        <fieldset className="form-grid-wide">
          <legend>Entreprise</legend>
          <div className="form-grid">
            <label className="field">Nom de l’entreprise<input style={inputStyle} required value={nom} onChange={e => setNom(e.target.value)} placeholder="Raison sociale" /></label>
            <label className="field">Forme juridique<input style={inputStyle} value={formeJuridique} onChange={e => setFormeJuridique(e.target.value)} /></label>
            <label className="field">Siège social<input style={inputStyle} value={siegeSocial} onChange={e => setSiegeSocial(e.target.value)} /></label>
            <label className="field">Activité<input style={inputStyle} value={activite} onChange={e => setActivite(e.target.value)} /></label>
            <label className="field">Responsable entreprise — nom<input style={inputStyle} value={responsableNom} onChange={e => setResponsableNom(e.target.value)} placeholder={nomCompletResponsable || 'Repris du responsable'} /></label>
            <label className="field">Contact responsable<input style={inputStyle} value={contactResponsable} onChange={e => setContactResponsable(e.target.value)} placeholder={contactResponsableCompte || 'Repris du contact du compte'} /></label>
          </div>
        </fieldset>

        <fieldset className="form-grid-wide">
          <legend>Lots de produits à rattacher</legend>
          <p className="sub">
            Sélectionnez les références de lot produites par l’entreprise. L’ID
            de l’entreprise sera automatiquement rattaché aux produits et les
            références unique et de lot groupé seront générées.
          </p>
          {lotsError && <div role="alert" className="section-error">{lotsError}</div>}
          {lotsLoading && <p className="sub">Chargement des lots de produits…</p>}
          {!lotsLoading && !lotsError && lots.length === 0 && (
            <p className="sub">
              Aucun lot de produits non rattaché n’est disponible. Les lots
              peuvent être créés via l’import de produits.
            </p>
          )}
          {!lotsLoading && lots.length > 0 && (
            <label className="field form-grid-wide">
              Référence de lot produit
              <select
                multiple
                size={Math.min(8, Math.max(3, lots.length))}
                style={inputStyle}
                value={lotsSelectionnes}
                onChange={(e) =>
                  setLotsSelectionnes(
                    Array.from(e.target.selectedOptions, (option) => option.value),
                  )
                }
              >
                {lots.map((lot) => (
                  <option key={lot.id} value={lot.id}>
                    {lot.code_lot} — {lot.caracteristiques.modele ?? 'Modèle non renseigné'}
                    {lot.caracteristiques.combustible ? ` + ${lot.caracteristiques.combustible}` : ''} ·{' '}
                    {lot.nombre_produits} produit(s) · {lot.unites} unité(s)
                  </option>
                ))}
              </select>
            </label>
          )}
          {lotsChoisis.map((lot) => (
            <div
              key={lot.id}
              className="card"
              style={{ width: '100%', fontSize: 12 }}
            >
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>{lot.code_lot}</b>
                <span style={{ color: 'var(--muted)' }}>
                  {lot.nombre_produits} produit(s) · {lot.unites} unité(s)
                </span>
              </div>
              <p className="sub">
                Modèle : {lot.caracteristiques.modele ?? '—'} · Catégorie :{' '}
                {lot.caracteristiques.categorie ?? '—'} · Combustible :{' '}
                {lot.caracteristiques.combustible ?? '—'}
              </p>
              <p className="sub">
                Référence unique : {lot.reference_unique ?? '—'} · Référence lot
                groupé : {lot.reference_lot_groupee ?? '—'}
              </p>
              <p className="sub">
                Norme : {lot.caracteristiques.norme_reference} · Essai :{' '}
                {lot.caracteristiques.resultat_essai} · Conformité :{' '}
                {lot.caracteristiques.statut_conformite ?? '—'}
              </p>
              <p className="sub">
                Matériau : {lot.caracteristiques.materiau ?? '—'} · Masse :{' '}
                {lot.caracteristiques.masse ?? '—'} kg · Rendement :{' '}
                {lot.caracteristiques.rendement ?? '—'} % · Économie combustible :{' '}
                {lot.caracteristiques.economie_combustible ?? '—'} %
              </p>
              <p className="sub">
                Chambre combustion : {lot.caracteristiques.chambre_combustion ?? '—'} ·
                Insert : {lot.caracteristiques.epaisseur_insert ?? '—'} mm · Coque :{' '}
                {lot.caracteristiques.epaisseur_coque ?? '—'} mm · Pose marmite :{' '}
                {lot.caracteristiques.hauteur_pose_marmite ?? '—'} mm
              </p>
              <p className="sub">
                Dimensions : {lot.caracteristiques.dimensions ?? '—'} · Durée de vie :{' '}
                {lot.caracteristiques.duree_vie ?? '—'} · Prix indicatif :{' '}
                {lot.caracteristiques.prix_indicatif ?? '—'}
              </p>
            </div>
          ))}
        </fieldset>

        <fieldset className="form-grid-wide">
          <legend>Compte du responsable entreprise</legend>
          <div className="form-grid">
            <label className="field">Prénom<input style={inputStyle} required value={prenomResponsable} onChange={e => setPrenomResponsable(e.target.value)} /></label>
            <label className="field">Nom<input style={inputStyle} required value={nomResponsable} onChange={e => setNomResponsable(e.target.value)} /></label>
            <label className="field">Contact<input style={inputStyle} required value={contactResponsableCompte} onChange={e => setContactResponsableCompte(e.target.value)} /></label>
            <label className="field">Email<input style={inputStyle} type="email" required value={emailResponsable} onChange={e => setEmailResponsable(e.target.value)} /></label>
            <label className="field">Nom entreprise (repris automatiquement)<input style={inputStyle} readOnly value={nom} placeholder="Nom de l’entreprise" /></label>
            <label className="field">Adresse<input style={inputStyle} value={adresseResponsable} onChange={e => setAdresseResponsable(e.target.value)} placeholder={siegeSocial || 'Siège social'} /></label>
            <label className="field form-grid-wide">Identifiant entreprise (généré après création)<input style={inputStyle} readOnly value={code} /></label>
          </div>
        </fieldset>

        <div className="form-actions form-grid-wide">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Création…' : 'Créer l’entreprise et le responsable'}</button>
        </div>
      </form>
    </Modal>
  );
}
