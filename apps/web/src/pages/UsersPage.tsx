import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import UserFormModal, { UserEditModal, type RoleOption } from '../components/users/UserFormModal';
import MotDePasseModal from '../components/modals/MotDePasseModal';
import Modal from '../components/ui/Modal';
import TablePagination from '../components/ui/TablePagination';
import { usePagination } from '../hooks/usePagination';
import {
  createAgentTerrain,
  createUser,
  deleteUser,
  listRoles,
  listUsers,
  updateUser,
  type CreateUserPayload,
  type RoleUtilisateur,
  type UpdateUserPayload,
  type UtilisateurDto,
} from '../services/users.service';
import { listOrganizations, type OrganisationDto } from '../services/entreprises.service';
import { listerEntrepots, type EntrepotDto } from '../services/entrepots.api';
import { useAuthStore } from '../store/auth.store';

const inputStyle = {
  width: '100%',
  padding: '9px 11px',
  border: '1px solid var(--line)',
  borderRadius: 7,
  color: 'var(--ink)',
  background: 'var(--card-bg)',
};

const formulaireVide = (): CreateUserPayload => ({
  nom_utilisateur: '',
  email: '',
  prenom: '',
  nom: '',
  id_role: '',
  telephone: '',
  code_pin: '',
  adresse: '',
  sous_role: '',
  id_organisation: '',
  dolibarr_tiers_id: '',
  nom_responsable: '',
  contact: '',
});

export default function UsersPage() {
  const [users, setUsers] = useState<UtilisateurDto[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [organizations, setOrganizations] = useState<OrganisationDto[]>([]);
  const [warehouses, setWarehouses] = useState<EntrepotDto[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [organizationFilter, setOrganizationFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [createdUsername, setCreatedUsername] = useState('');
  const [createdTelephone, setCreatedTelephone] = useState<string | undefined>();
  const [createdCodePin, setCreatedCodePin] = useState<string | undefined>();
  const [emailStatus, setEmailStatus] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [form, setForm] = useState<CreateUserPayload>(formulaireVide);
  const [editingUser, setEditingUser] = useState<UtilisateurDto | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [userToDelete, setUserToDelete] = useState<UtilisateurDto | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const currentUserId = useAuthStore((state) => state.user?.id);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [result, orgs] = await Promise.all([listUsers(), listOrganizations()]);
      setUsers(result.data);
      setOrganizations(orgs.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chargement impossible');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void listRoles().then(setRoles).catch(e => {
      setError(e instanceof Error ? e.message : 'Chargement des rôles impossible');
    });
    void listerEntrepots().then(setWarehouses).catch(e => {
      setError(e instanceof Error ? e.message : 'Chargement des entrepôts impossible');
    });
  }, [refresh]);

  const visibleUsers = useMemo(() => users.filter(user => {
    const organisation = `${user.organisation?.nom ?? ''} ${user.organisation?.id ?? ''} ${user.dolibarr_tiers_id ?? ''}`.toLowerCase();
    return (!roleFilter || user.role?.nom === roleFilter) &&
      (!statusFilter || (statusFilter === 'actif' ? user.est_actif : !user.est_actif)) &&
      (!organizationFilter || organisation.includes(organizationFilter.toLowerCase().trim()));
  }), [users, roleFilter, statusFilter, organizationFilter]);

  const pagination = usePagination(visibleUsers, {
    resetKey: `${roleFilter}|${statusFilter}|${organizationFilter}`,
  });

  const roleName = roles.find(role => role.id === form.id_role)?.nom ?? '';
  const estInstitution = roleName === 'MINISTERE';

  const maj = <K extends keyof CreateUserPayload>(key: K, value: CreateUserPayload[K]) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const closeCreate = () => {
    setCreateOpen(false);
    setFormError('');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (!roleName) throw new Error('Sélectionnez un rôle.');

      if (roleName === 'AGENT_TERRAIN') {
        const telephone = (form.telephone ?? '').trim();
        const codePin = (form.code_pin ?? '').trim();
        const nom = (form.nom ?? '').trim();
        const prenoms = (form.prenom ?? '').trim();
        if (!nom || !prenoms || !telephone) {
          throw new Error('Le nom, les prénoms et le numéro de téléphone sont obligatoires.');
        }
        if (!/^\d{4}$/.test(codePin)) {
          throw new Error('Le code PIN doit contenir exactement 4 chiffres.');
        }

        const response = await createAgentTerrain({
          role: 'AGENT_TERRAIN',
          nom,
          prenoms,
          telephone,
          code_pin: codePin,
        });
        setTemporaryPassword('');
        setCreatedUsername(response.data.utilisateur.nom_utilisateur);
        setCreatedTelephone(telephone);
        setCreatedCodePin(codePin);
        setEmailStatus('');
      } else {
        let payload: CreateUserPayload;
        if (estInstitution) {
          const nom = (form.nom ?? '').trim();
          const nomResponsable = (form.nom_responsable ?? '').trim();
          const contact = (form.contact ?? '').trim();
          const adresse = (form.adresse ?? '').trim();
          const email = (form.email ?? '').trim();
          if (!nom || !nomResponsable || !contact || !adresse || !email) {
            throw new Error('Tous les champs du compte Ministère sont obligatoires.');
          }
          payload = {
            type: 'MINISTERE',
            nom,
            prenom: '',
            nom_responsable: nomResponsable,
            contact,
            adresse,
            email,
            dolibarr_tiers_id: form.dolibarr_tiers_id?.trim() || undefined,
          };
        } else if (roleName === 'RESPONSABLE_PRODUIT') {
          const telephone = (form.telephone ?? '').trim();
          const codePin = (form.code_pin ?? '').trim();
          const nom = (form.nom ?? '').trim();
          const prenoms = (form.prenom ?? '').trim();
          if (!nom || !prenoms || !telephone) {
            throw new Error('Le nom, les prénoms et le numéro de téléphone sont obligatoires.');
          }
          if (!/^\d{4}$/.test(codePin)) {
            throw new Error('Le code PIN doit contenir exactement 4 chiffres.');
          }
          payload = {
            role: 'RESPONSABLE_PRODUIT',
            nom,
            prenom: prenoms,
            telephone,
            code_pin: codePin,
          };
        } else {
          payload = { ...form, role: roleName as RoleUtilisateur };
        }

        const response = await createUser(payload);
        setTemporaryPassword(response.data.mot_de_passe_temporaire);
        setCreatedUsername(response.data.utilisateur.nom_utilisateur);
        setCreatedTelephone(undefined);
        setCreatedCodePin(undefined);
        setEmailStatus(
          response.data.email_envoye
            ? `Les identifiants ont été envoyés par e-mail à ${response.data.utilisateur.email}.`
            : `Le compte est actif, mais l'e-mail n'a pas pu être envoyé${response.data.erreur_email ? ` : ${response.data.erreur_email}` : '.'}`,
        );
      }

      if (roleName === 'RESPONSABLE_PRODUIT') {
        setTemporaryPassword('');
        setCreatedTelephone((form.telephone ?? '').trim());
        setCreatedCodePin((form.code_pin ?? '').trim());
        setEmailStatus('');
      }
      setCreateOpen(false);
      setPasswordOpen(true);
      setForm(formulaireVide());
      await refresh();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Création du compte impossible.');
    } finally {
      setSaving(false);
    }
  };

  const submitUpdate = async (payload: UpdateUserPayload) => {
    if (!editingUser) return;
    setEditSaving(true);
    setEditError('');
    try {
      // Le format du code PIN (4 ou 6 chiffres selon le rôle) est vérifié dans la modale.
      await updateUser(editingUser.id, payload);
      const nom = editingUser.nom_utilisateur;
      setEditingUser(null);
      setSuccessMessage(
        payload.code_pin
          ? `Code PIN de ${nom} modifié. Toutes ses sessions ont été fermées : il doit se reconnecter avec son numéro de téléphone et le nouveau code.`
          : `Compte ${nom} mis à jour.`,
      );
      await refresh();
    } catch (e) {
      setEditError(e instanceof Error ? e.message : 'Modification impossible.');
    } finally {
      setEditSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!userToDelete || deleteSaving) return;
    setDeleteSaving(true);
    setDeleteError('');
    try {
      await deleteUser(userToDelete.id);
      setUsers((current) =>
        current.filter((user) => user.id !== userToDelete.id),
      );
      setUserToDelete(null);
    } catch (e) {
      setDeleteError(
        e instanceof Error ? e.message : 'Suppression du compte impossible.',
      );
    } finally {
      setDeleteSaving(false);
    }
  };

  const estCompteInstitutionnel = (user: UtilisateurDto) => user.role?.nom === 'MINISTERE';

  return (
    <WorkspaceLayout tag="· COOKTRACE — Utilisateurs">
      <header className="page-heading">
        <div>
          <h1>Utilisateurs</h1>
          <p className="sub">Comptes, rôles, rattachement Dolibarr et état d’accès.</p>
        </div>
        <button className="btn primary" onClick={() => setCreateOpen(true)}>Créer un utilisateur</button>
      </header>
      {error && <div role="alert" className="section-error">{error}</div>}
      {successMessage && (
        <div role="status" className="callout" style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <span style={{ flex: 1 }}>{successMessage}</span>
          <button type="button" className="btn" onClick={() => setSuccessMessage('')} aria-label="Masquer le message">OK</button>
        </div>
      )}
      <section className="card" aria-label="Filtres utilisateurs">
        <div className="filter-grid">
          <label className="field">Rôle
            <select style={inputStyle} value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
              <option value="">Tous les rôles</option>
              {roles.map(role => <option key={role.id} value={role.nom}>{role.libelle}</option>)}
            </select>
          </label>
          <label className="field">Organisation / tiers Dolibarr
            <input style={inputStyle} value={organizationFilter} onChange={event => setOrganizationFilter(event.target.value)} placeholder="Nom ou identifiant" />
          </label>
          <label className="field">Statut
            <select style={inputStyle} value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="">Tous</option><option value="actif">Actifs</option><option value="inactif">Inactifs</option>
            </select>
          </label>
        </div>
      </section>
      <section className="card table-card">
        <div className="section-heading">
          <h2>Comptes ({visibleUsers.length})</h2>
          <button className="btn" onClick={() => void refresh()} disabled={loading}>Actualiser</button>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr>
              <th>Nom d’utilisateur</th><th>Email</th><th>Rôle</th><th>Sous-rôle</th>
              <th>Organisation / tiers</th><th>Projets / régions</th><th>Statut</th><th>Création</th><th>Actions</th>
            </tr></thead>
            <tbody>
              {pagination.pageItems.map(user => {
                const institution = estCompteInstitutionnel(user);
                const regions = user.regions ?? [];
                const projets = user.projet_ids ?? [];
                return <tr key={user.id}>
                  <td className="strong-cell">{user.nom_utilisateur}</td>
                  <td>{user.email}</td>
                  <td><span className="status-pill blue">{user.role?.libelle ?? user.role?.nom ?? 'Non défini'}</span></td>
                  <td>{user.sous_role ?? '—'}</td>
                  <td>{user.organisation?.nom ?? user.id_organisation ?? '—'}
                    {user.role?.nom !== 'AGENT_TERRAIN' && user.dolibarr_tiers_id && <small className="cell-secondary">Tiers {user.dolibarr_tiers_id}</small>}
                  </td>
                  <td>{institution
                    ? <>{projets.length} projet(s){regions.length > 0 && <small className="cell-secondary">{regions.join(', ')}</small>}</>
                    : '—'}</td>
                  <td><span className={`status-pill ${user.est_actif ? 'green' : 'grey'}`}>{user.est_actif ? 'Actif' : 'Inactif'}</span></td>
                  <td>{user.date_creation ? new Date(user.date_creation).toLocaleDateString('fr-FR') : '—'}</td>
                  <td>
                    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn" onClick={() => { setEditError(''); setEditingUser(user); }}>Modifier</button>
                      {user.id === currentUserId ? (
                        <button
                          className="btn danger"
                          type="button"
                          disabled
                          title="Vous ne pouvez pas supprimer votre propre compte."
                        >
                          Supprimer
                        </button>
                      ) : (
                        <button
                          className="btn danger"
                          type="button"
                          onClick={() => {
                            setDeleteError('');
                            setUserToDelete(user);
                          }}
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </td>
                </tr>;
              })}
              {!loading && visibleUsers.length === 0 && <tr><td colSpan={9} className="empty-cell">Aucun compte ne correspond aux filtres.</td></tr>}
              {loading && <tr><td colSpan={9} className="empty-cell">Chargement des comptes…</td></tr>}
            </tbody>
          </table>
        </div>
        <TablePagination {...pagination} onPageChange={pagination.setPage} libelle="comptes" />
      </section>

      {createOpen && <UserFormModal
        form={form}
        roles={roles}
        roleName={roleName}
        organizations={organizations}
        error={formError}
        saving={saving}
        onChange={maj}
        onClose={closeCreate}
        onSubmit={submit}
      />}
      {editingUser && <UserEditModal
        user={editingUser}
        warehouses={warehouses}
        saving={editSaving}
        error={editError}
        onClose={() => setEditingUser(null)}
        onSubmit={payload => void submitUpdate(payload)}
      />}
      {userToDelete && (
        <Modal
          title="Confirmer la suppression du compte"
          onClose={() => {
            if (!deleteSaving) setUserToDelete(null);
          }}
          closeOnBackdrop={!deleteSaving}
          showClose={!deleteSaving}
        >
          <p>
            Confirmez-vous la suppression de <strong>{userToDelete.nom_utilisateur}</strong>
            {' '}({userToDelete.email}) ? Son accès sera désactivé et son historique conservé.
          </p>
          {deleteError && (
            <div role="alert" className="section-error">{deleteError}</div>
          )}
          <div className="form-actions">
            <button
              className="btn"
              type="button"
              disabled={deleteSaving}
              onClick={() => setUserToDelete(null)}
            >
              Annuler
            </button>
            <button
              className="btn danger"
              type="button"
              disabled={deleteSaving}
              onClick={() => void confirmDelete()}
            >
              {deleteSaving ? 'Suppression…' : 'Confirmer la suppression'}
            </button>
          </div>
        </Modal>
      )}
      <MotDePasseModal
        isOpen={passwordOpen}
        motDePasse={temporaryPassword}
        nomUtilisateur={createdUsername}
        telephone={createdTelephone}
        codePin={createdCodePin}
        statutEmail={emailStatus}
        onClose={() => setPasswordOpen(false)}
      />
    </WorkspaceLayout>
  );
}
