import { useEffect, useState, type FormEvent } from 'react';
import Modal from '../ui/Modal';
import type { OrganisationDto } from '../../services/entreprises.service';
import type {
  CreateUserPayload,
  UpdateUserPayload,
  UtilisateurDto,
} from '../../services/users.service';
import type { EntrepotDto } from '../../services/entrepots.api';

const inputStyle = {
  width: '100%',
  padding: '9px 11px',
  border: '1px solid var(--line)',
  borderRadius: 7,
  color: 'var(--ink)',
  background: 'var(--card-bg)',
};

export interface RoleOption {
  id: string;
  nom: string;
  libelle: string;
}

interface UserFormModalProps {
  form: CreateUserPayload;
  roles: RoleOption[];
  roleName: string;
  organizations: OrganisationDto[];
  error: string;
  saving: boolean;
  onChange: <K extends keyof CreateUserPayload>(
    key: K,
    value: CreateUserPayload[K],
  ) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export default function UserFormModal({
  form,
  roles,
  roleName,
  organizations,
  error,
  saving,
  onChange,
  onClose,
  onSubmit,
}: UserFormModalProps) {
  const isAgent = roleName === 'AGENT_TERRAIN' || roleName === 'RESPONSABLE_PRODUIT';
  const isMinistry = roleName === 'MINISTERE';

  return (
    <Modal title="Créer un utilisateur" onClose={onClose} size="wide">
      <p className="sub">Le mot de passe temporaire sera affiché une seule fois après la création.</p>
      {error && <div role="alert" className="section-error">{error}</div>}
      <form onSubmit={onSubmit} className="form-grid">
        <label className="field form-grid-wide">
          Rôle
          <select
            style={inputStyle}
            required
            value={form.id_role ?? ''}
            onChange={event => onChange('id_role', event.target.value)}
          >
            <option value="">Choisir un rôle</option>
            {roles
              .filter(role => !['RESPONSABLE_ENTREPRISE', 'REVENDEUR'].includes(role.nom))
              .map(role => <option key={role.id} value={role.id}>{role.libelle}</option>)}
          </select>
        </label>
        <p className="sub form-grid-wide">
          Le compte Responsable Entreprise est créé depuis la section « Entreprises ».
        </p>

        {isAgent && <>
          <label className="field">
            Nom
            <input style={inputStyle} required value={form.nom ?? ''} onChange={event => onChange('nom', event.target.value)} />
          </label>
          <label className="field">
            Prénoms
            <input style={inputStyle} required value={form.prenom ?? ''} onChange={event => onChange('prenom', event.target.value)} />
          </label>
          <label className="field">
            Numéro de téléphone
            <input style={inputStyle} required value={form.telephone ?? ''} onChange={event => onChange('telephone', event.target.value)} />
          </label>
          <label className="field">
            Code PIN (4 chiffres)
            <input
              style={inputStyle}
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              required
              value={form.code_pin ?? ''}
              onChange={event => onChange('code_pin', event.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </label>
        </>}

        {isMinistry && <>
          <label className="field">
            Type
            <input style={inputStyle} value="MINISTERE" readOnly />
          </label>
          <label className="field">
            Nom
            <input style={inputStyle} required value={form.nom ?? ''} onChange={event => onChange('nom', event.target.value)} />
          </label>
          <label className="field">
            Nom du responsable
            <input style={inputStyle} required value={form.nom_responsable ?? ''} onChange={event => onChange('nom_responsable', event.target.value)} />
          </label>
          <label className="field">
            Contact
            <input style={inputStyle} required value={form.contact ?? ''} onChange={event => onChange('contact', event.target.value)} />
          </label>
          <label className="field">
            Adresse
            <input style={inputStyle} required value={form.adresse ?? ''} onChange={event => onChange('adresse', event.target.value)} />
          </label>
          <label className="field">
            Email
            <input style={inputStyle} type="email" required value={form.email ?? ''} onChange={event => onChange('email', event.target.value)} />
          </label>
          <label className="field form-grid-wide">
            ID tiers Dolibarr (facultatif)
            <input style={inputStyle} value={form.dolibarr_tiers_id ?? ''} onChange={event => onChange('dolibarr_tiers_id', event.target.value)} />
            <small className="sub">Laisser vide pour création automatique dans Dolibarr.</small>
          </label>
        </>}

        {form.id_role && !isAgent && !isMinistry && <>
          <label className="field">
            Prénom
            <input style={inputStyle} required value={form.prenom ?? ''} onChange={event => onChange('prenom', event.target.value)} />
          </label>
          <label className="field">
            Nom
            <input style={inputStyle} required value={form.nom ?? ''} onChange={event => onChange('nom', event.target.value)} />
          </label>
          <label className="field">
            Nom d’utilisateur
            <input style={inputStyle} required minLength={3} value={form.nom_utilisateur ?? ''} onChange={event => onChange('nom_utilisateur', event.target.value)} />
          </label>
          <label className="field">
            Email
            <input style={inputStyle} type="email" required value={form.email ?? ''} onChange={event => onChange('email', event.target.value)} />
          </label>
          <label className="field">
            Téléphone
            <input style={inputStyle} value={form.telephone ?? ''} onChange={event => onChange('telephone', event.target.value)} />
          </label>
          <label className="field">
            Sous-rôle
            <input style={inputStyle} value={form.sous_role ?? ''} onChange={event => onChange('sous_role', event.target.value)} />
          </label>
          {roleName === 'RESPONSABLE_PRODUIT' && (
            <label className="field">
              Organisation
              <select style={inputStyle} required value={form.id_organisation ?? ''} onChange={event => onChange('id_organisation', event.target.value)}>
                <option value="">Choisir une organisation</option>
                {organizations.filter(org => org.type === 'PHAOS').map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
              </select>
            </label>
          )}
        </>}

        {form.id_role && <div className="form-actions form-grid-wide">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Création…' : 'Créer le compte'}</button>
        </div>}
      </form>
    </Modal>
  );
}

interface UserEditModalProps {
  user: UtilisateurDto;
  warehouses: EntrepotDto[];
  mode?: 'user' | 'revendeur';
  saving: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (payload: UpdateUserPayload) => void;
}

export function UserEditModal({
  user,
  warehouses,
  mode = 'user',
  saving,
  error,
  onClose,
  onSubmit,
}: UserEditModalProps) {
  const [form, setForm] = useState<UpdateUserPayload>({});
  const roleName = mode === 'revendeur' ? 'REVENDEUR' : user.role?.nom;
  const isMinistry = roleName === 'MINISTERE';
  const isAgent = roleName === 'AGENT_TERRAIN' || roleName === 'RESPONSABLE_PRODUIT';
  const isStock = roleName === 'RESPONSABLE_PRODUIT';
  const isEnterpriseManager = roleName === 'RESPONSABLE_ENTREPRISE';
  // Comptes « terrain » connectés par téléphone + code PIN : le Superadmin
  // en redéfinit le code ici (4 chiffres, 6 pour un revendeur).
  const isRevendeur = mode === 'revendeur' || roleName === 'REVENDEUR' || user.sous_role === 'REVENDEUR';
  const usesPin = isAgent || isRevendeur;
  const pinLength = isRevendeur ? 6 : 4;
  const [pinConfirmation, setPinConfirmation] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    setForm({
      nom: isMinistry ? user.nom_organisation ?? user.organisation?.nom ?? user.nom : user.nom,
      ...(!isMinistry && mode !== 'revendeur' ? { prenoms: user.prenoms ?? user.prenom } : {}),
      ...(isMinistry ? { nom_responsable: user.nom_responsable ?? '', contact: user.contact ?? '' } : {}),
      ...(!isAgent || mode === 'revendeur' ? { email: user.email } : {}),
      ...(!isMinistry ? { telephone: user.telephone ?? (mode === 'revendeur' ? user.contact : '') ?? '' } : {}),
      ...((isMinistry || isEnterpriseManager || mode === 'revendeur') ? { adresse: user.adresse ?? '' } : {}),
      ...(isMinistry ? { dolibarr_tiers_id: user.dolibarr_tiers_id ?? '' } : {}),
      ...(isStock ? { id_entrepot: user.id_entrepot ?? '' } : {}),
      ...(usesPin ? { code_pin: '' } : {}),
    });
    setPinConfirmation('');
    setLocalError('');
  }, [user, isAgent, isMinistry, isStock, isEnterpriseManager, mode, usesPin]);

  const setField = <K extends keyof UpdateUserPayload>(key: K, value: UpdateUserPayload[K]) => {
    setForm(current => ({ ...current, [key]: value }));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError('');
    const pin = form.code_pin ?? '';
    if (usesPin && pin) {
      if (!new RegExp(`^\\d{${pinLength}}$`).test(pin)) {
        setLocalError(`Le nouveau code PIN doit contenir exactement ${pinLength} chiffres.`);
        return;
      }
      if (pin !== pinConfirmation) {
        setLocalError('La confirmation ne correspond pas au nouveau code PIN.');
        return;
      }
    } else if (usesPin && pinConfirmation) {
      setLocalError('Saisissez le nouveau code PIN, ou videz le champ de confirmation.');
      return;
    }
    onSubmit(form);
  };

  return (
    <Modal
      title={mode === 'revendeur' ? 'Modifier le revendeur' : 'Modifier l’utilisateur'}
      onClose={onClose}
      size="wide"
    >
      {(localError || error) && <div role="alert" className="section-error">{localError || error}</div>}
      <form onSubmit={submit} className="form-grid">
        {isMinistry ? <>
          <label className="field">Nom<input style={inputStyle} required value={form.nom ?? ''} onChange={event => setField('nom', event.target.value)} /></label>
          <label className="field">Nom du responsable<input style={inputStyle} required value={form.nom_responsable ?? ''} onChange={event => setField('nom_responsable', event.target.value)} /></label>
          <label className="field">Contact<input style={inputStyle} required value={form.contact ?? ''} onChange={event => setField('contact', event.target.value)} /></label>
          <label className="field">Adresse<input style={inputStyle} required value={form.adresse ?? ''} onChange={event => setField('adresse', event.target.value)} /></label>
          <label className="field">Email<input style={inputStyle} type="email" required value={form.email ?? ''} onChange={event => setField('email', event.target.value)} /></label>
          <label className="field">ID tiers Dolibarr<input style={inputStyle} value={form.dolibarr_tiers_id ?? ''} onChange={event => setField('dolibarr_tiers_id', event.target.value)} /></label>
        </> : <>
          <label className="field">Nom<input style={inputStyle} required value={form.nom ?? ''} onChange={event => setField('nom', event.target.value)} /></label>
          {mode !== 'revendeur' && <label className="field">Prénoms<input style={inputStyle} value={form.prenoms ?? ''} onChange={event => setField('prenoms', event.target.value)} /></label>}
          {!isAgent && <label className="field">Email<input style={inputStyle} type="email" value={form.email ?? ''} onChange={event => setField('email', event.target.value)} /></label>}
          <label className="field">{mode === 'revendeur' ? 'Contact / téléphone' : 'Téléphone'}<input style={inputStyle} value={form.telephone ?? ''} onChange={event => setField('telephone', event.target.value)} /></label>
          {(isEnterpriseManager || mode === 'revendeur') && <label className="field">Adresse / point de vente<input style={inputStyle} value={form.adresse ?? ''} onChange={event => setField('adresse', event.target.value)} /></label>}
          {usesPin && <>
            <label className="field">Nouveau code PIN ({pinLength} chiffres)
              <input style={inputStyle} type="password" inputMode="numeric" autoComplete="new-password" maxLength={pinLength} placeholder="Laisser vide pour conserver" value={form.code_pin ?? ''} onChange={event => { setLocalError(''); setField('code_pin', event.target.value.replace(/\D/g, '').slice(0, pinLength)); }} />
            </label>
            <label className="field">Confirmer le code PIN
              <input style={inputStyle} type="password" inputMode="numeric" autoComplete="new-password" maxLength={pinLength} value={pinConfirmation} disabled={!form.code_pin} onChange={event => { setLocalError(''); setPinConfirmation(event.target.value.replace(/\D/g, '').slice(0, pinLength)); }} />
            </label>
            {form.code_pin && <div className="callout amber form-grid-wide" role="note">
              Après enregistrement, toutes les sessions de cet utilisateur (application mobile et web) seront fermées : il devra se reconnecter avec son numéro de téléphone et ce nouveau code PIN.
            </div>}
          </>}
          {isStock && <label className="field">Entrepôt affecté
            <select style={inputStyle} value={form.id_entrepot ?? ''} onChange={event => setField('id_entrepot', event.target.value || null)}>
              <option value="">Aucun entrepôt</option>
              {warehouses.map(warehouse => <option key={warehouse.id} value={warehouse.id}>{warehouse.nom}</option>)}
            </select>
          </label>}
        </>}
        <div className="form-actions form-grid-wide">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  );
}
