import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader';
import Badge from '../components/ui/Badge';
import CreateEnterpriseModal from '../components/modals/CreateEnterpriseModal';
import MotDePasseModal from '../components/modals/MotDePasseModal';
import {
  listEnterprises,
  type CreateEnterpriseResponse,
  type OrganisationDto,
} from '../services/entreprises.service';

export default function EntreprisesSection() {
  const [list, setList] = useState<OrganisationDto[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreateEnterpriseResponse | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listEnterprises();
      setList(result.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement des entreprises impossible');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const onCreated = (response: CreateEnterpriseResponse) => {
    setCreated(response);
    setPasswordOpen(true);
    void refresh();
  };

  return (
    <>
      <PageHeader
        title="Entreprises accompagnées"
        subtitle={`${list.length} entreprise(s) enregistrée(s) — création avec responsable et synchronisation Dolibarr.`}
        action={<button className="btn primary" onClick={() => setCreating(true)}>+ Créer une entreprise</button>}
      />
      {error && <div role="alert" className="section-error">{error}</div>}
      {created && (
        <div className="card" role="status">
          <b>Entreprise créée : {created.data.entreprise.name}</b>
          <p className="sub">
            ID entreprise : {created.data.entreprise.id} · Tiers Dolibarr : {created.data.dolibarr_tiers_id ?? created.data.entreprise.dolibarrTiersId ?? '—'} · Responsable : {created.data.utilisateur.nom_utilisateur}
          </p>
        </div>
      )}
      {loading && <div className="card">Chargement des entreprises…</div>}
      {!loading && list.length === 0 && !error && <div className="card">Aucune entreprise enregistrée.</div>}
      <div className="grid g3">
        {list.map((c) => (
          <div className="card" key={c.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b style={{ fontSize: 15 }}>{c.name}</b>
              <span style={{ color: 'var(--muted)', fontSize: 11 }}>{c.code}</span>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 11 }}>
              {c.formeJuridique ?? '—'} · {c.address ?? 'Siège social non renseigné'} · {c.activite ?? 'Activité non renseignée'}
            </p>
            <p style={{ fontSize: 11 }}>
              Responsable : {c.responsableNom ?? '—'} · Contact : {c.contactResponsable ?? '—'}
            </p>
            <div className="row">
              <Badge tone="amber">COMPANY</Badge>
              {c.dolibarrTiersId && <Badge tone="green">Tiers Dolibarr {c.dolibarrTiersId}</Badge>}
            </div>
          </div>
        ))}
      </div>
      {creating && (
        <CreateEnterpriseModal
          onClose={() => setCreating(false)}
          onCreated={onCreated}
        />
      )}
      <MotDePasseModal
        isOpen={passwordOpen}
        motDePasse={created?.data.mot_de_passe_temporaire ?? ''}
        nomUtilisateur=        {created?.data.utilisateur.nom_utilisateur ?? ''}
        onClose={() => setPasswordOpen(false)}
      />
    </>
  );
}
