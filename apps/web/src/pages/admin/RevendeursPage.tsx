import { Fragment, useCallback, useEffect, useState } from 'react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import { UserEditModal } from '../../components/users/UserFormModal';
import {
  getRevendeurs,
  updateRevendeur,
  type RevendeurDto,
} from '../../services/revendeurs.service';
import type { UpdateUserPayload } from '../../services/users.service';
import DetailStockRevendeur from '../../components/revendeurs/DetailStockRevendeur';

export default function RevendeursPage() {
  const [revendeurs, setRevendeurs] = useState<RevendeurDto[]>([]);
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<RevendeurDto | null>(null);

  const basculerDetail = (id: string) => {
    setOuverts((actuels) => {
      const suivants = new Set(actuels);
      if (suivants.has(id)) suivants.delete(id);
      else suivants.add(id);
      return suivants;
    });
  };
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRevendeurs(await getRevendeurs());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement des revendeurs impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const submitUpdate = async (payload: UpdateUserPayload) => {
    if (!selected) return;
    setSaving(true);
    setEditError('');
    try {
      if (payload.code_pin && !/^\d{6}$/.test(payload.code_pin)) {
        throw new Error('Le nouveau code PIN doit contenir exactement 6 chiffres.');
      }
      await updateRevendeur(selected.id, payload);
      setSelected(null);
      await refresh();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Modification du revendeur impossible.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceLayout tag="· COOKTRACE — Revendeurs">
      <header className="page-heading">
        <div><h1>Revendeurs</h1><p className="sub">Comptes revendeurs associés aux ventes et points de vente.</p></div>
        <button className="btn" onClick={() => void refresh()} disabled={loading}>Actualiser</button>
      </header>
      {error && <div role="alert" className="section-error">{error}</div>}
      <section className="card table-card">
        <div className="section-heading"><h2>Revendeurs ({revendeurs.length})</h2></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Nom</th><th>Contact / téléphone</th><th>Adresse / point de vente</th><th>Stock</th><th>Actions</th></tr></thead>
            <tbody>
              {revendeurs.map(revendeur => {
                const ouvert = ouverts.has(revendeur.id);
                const vendus = revendeur.produits_stock.length - revendeur.stock;
                return (
                  <Fragment key={revendeur.id}>
                    <tr>
                      <td className="strong-cell">{revendeur.nom}</td>
                      <td>{revendeur.contact ?? revendeur.telephone ?? '—'}</td>
                      <td>{revendeur.adresse ?? '—'}</td>
                      <td>
                        <strong>{revendeur.stock}</strong> en stock
                        {revendeur.produits_stock.length > 0 && (
                          <span className="cell-secondary" style={{ display: 'block', fontSize: 12 }}>
                            {revendeur.produits_stock.length} reçu(s) · {vendus} vendu(s)
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="btn"
                            onClick={() => basculerDetail(revendeur.id)}
                            disabled={revendeur.produits_stock.length === 0}
                            aria-expanded={ouvert}
                          >
                            {ouvert ? 'Masquer le détail' : 'Détail stock'}
                          </button>
                          <button className="btn" onClick={() => { setEditError(''); setSelected(revendeur); }}>Modifier</button>
                        </div>
                      </td>
                    </tr>
                    {ouvert && (
                      <tr>
                        <td colSpan={5} style={{ background: 'var(--surface-2, rgba(127,127,127,0.06))' }}>
                          <DetailStockRevendeur produits={revendeur.produits_stock} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!loading && revendeurs.length === 0 && <tr><td colSpan={5} className="empty-cell">Aucun revendeur trouvé.</td></tr>}
              {loading && <tr><td colSpan={5} className="empty-cell">Chargement des revendeurs…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {selected && <UserEditModal
        user={selected}
        warehouses={[]}
        mode="revendeur"
        saving={saving}
        error={editError}
        onClose={() => setSelected(null)}
        onSubmit={payload => void submitUpdate(payload)}
      />}
    </WorkspaceLayout>
  );
}
