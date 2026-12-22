import { useState, type FormEvent } from 'react';
import { Pencil } from 'lucide-react';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import { useAuthStore } from '../store/auth.store';
import { changerMotDePasseProfil, modifierMonProfil } from '../services/users.service';
import { formaterTelephoneMadagascar, telephoneMadagascarValide } from '../utils/telephoneMadagascar';
import { nomAffiche } from '../utils/nomUtilisateur';

export default function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const basePath = role === 'MINISTERE' ? '/institution' : role === 'RESPONSABLE_ENTREPRISE' ? '/company' : '/admin';
  const roleName = user?.role?.nom?.toUpperCase();
  const peutChangerMotDePasse =
    roleName === 'MINISTERE' || roleName === 'RESPONSABLE_ENTREPRISE';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Modification des informations du profil
  const [edition, setEdition] = useState(false);
  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [motDePasseProfil, setMotDePasseProfil] = useState('');
  const [enregistrement, setEnregistrement] = useState(false);
  const [messageProfil, setMessageProfil] = useState('');
  const [erreurProfil, setErreurProfil] = useState('');

  const telephoneActuel = user?.telephone ?? '';
  const identifiantChange =
    edition &&
    (email.trim().toLowerCase() !== (user?.email ?? '').toLowerCase() ||
      (formaterTelephoneMadagascar(telephone) ?? '') !== (formaterTelephoneMadagascar(telephoneActuel) ?? ''));

  const ouvrirEdition = () => {
    setPrenom(user?.prenom ?? '');
    setNom(user?.nom ?? '');
    setEmail(user?.email ?? '');
    setTelephone(telephoneActuel);
    setMotDePasseProfil('');
    setErreurProfil('');
    setMessageProfil('');
    setEdition(true);
  };

  const enregistrerProfil = async (event: FormEvent) => {
    event.preventDefault();
    setErreurProfil('');
    setMessageProfil('');
    if (telephone.trim() && !telephoneMadagascarValide(telephone)) {
      setErreurProfil('Numéro de téléphone invalide (format attendu : 03X XX XXX XX).');
      return;
    }
    setEnregistrement(true);
    try {
      const result = await modifierMonProfil({
        prenom,
        nom,
        email,
        telephone,
        ...(identifiantChange ? { mot_de_passe_actuel: motDePasseProfil } : {}),
      });
      if (user && result.profil) {
        // Mise à jour locale sans toucher à la session (pas de setUser).
        useAuthStore.setState({ user: { ...user, ...result.profil } });
      }
      setMessageProfil(result.message);
      setEdition(false);
    } catch (err) {
      setErreurProfil(err instanceof Error ? err.message : 'Modification du profil impossible.');
    } finally {
      setEnregistrement(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (newPassword !== confirmation) {
      setError('La confirmation du nouveau mot de passe ne correspond pas.');
      return;
    }
    setLoading(true);
    try {
      const result = await changerMotDePasseProfil({ currentPassword, newPassword });
      setMessage(result.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmation('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Modification du mot de passe impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <WorkspaceLayout basePath={basePath} tag="· PHAOS TRACE — Profil">
      <header className="page-heading">
        <div>
          <h1>Profil</h1>
          <p className="sub">Informations du compte connecté</p>
        </div>
      </header>

      {user?.doit_changer_mot_de_passe && peutChangerMotDePasse && (
        <div role="status" className="section-error" style={{ background: 'rgba(234,179,8,.12)', color: 'var(--ink)' }}>
          Vous utilisez un mot de passe temporaire. Modifiez-le dès maintenant depuis votre profil.
        </div>
      )}

      <section className="card" style={{ maxWidth: 640, padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Informations</h2>
          {!edition && (
            <button type="button" className="btn" onClick={ouvrirEdition}>
              <Pencil size={13} /> Modifier
            </button>
          )}
        </div>
        {messageProfil && <div role="status" className="section-error" style={{ background: 'rgba(16,185,129,.12)', marginTop: 12 }}>{messageProfil}</div>}

        {!edition ? (
          <>
            <p><strong>Nom :</strong> {nomAffiche(user) || '—'}</p>
            <p><strong>Email :</strong> {user?.email || '—'}</p>
            <p><strong>Téléphone :</strong> {formaterTelephoneMadagascar(user?.telephone) || '—'}</p>
            {user?.organisation?.nom && <p><strong>Organisation :</strong> {user.organisation.nom}</p>}
            <p><strong>Rôle :</strong> {user?.role?.libelle || roleName || '—'}</p>
          </>
        ) : (
          <form onSubmit={enregistrerProfil} style={{ marginTop: 14 }}>
            {erreurProfil && <div role="alert" className="section-error">{erreurProfil}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <label className="field" style={{ display: 'block' }}>
                Prénom
                <input required maxLength={100} value={prenom} onChange={(e) => setPrenom(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                Nom
                <input required maxLength={100} value={nom} onChange={(e) => setNom(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                Email
                <input type="email" required maxLength={255} value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
              </label>
              <label className="field" style={{ display: 'block' }}>
                Téléphone
                <input type="tel" placeholder="03X XX XXX XX" maxLength={20} value={telephone} onChange={(e) => setTelephone(e.target.value)} onBlur={() => setTelephone(formaterTelephoneMadagascar(telephone) ?? '')} style={{ width: '100%', marginTop: 6 }} />
              </label>
            </div>
            {identifiantChange && (
              <label className="field" style={{ display: 'block', marginTop: 12 }}>
                Mot de passe actuel (requis pour changer l'email ou le téléphone)
                <input type="password" required value={motDePasseProfil} onChange={(e) => setMotDePasseProfil(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
              </label>
            )}
            <p style={{ fontSize: 12, color: 'var(--muted)', margin: '10px 0' }}>
              L'administrateur PHAOS est notifié de toute modification de votre profil.
            </p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn primary" type="submit" disabled={enregistrement}>
                {enregistrement ? 'Enregistrement…' : 'Enregistrer'}
              </button>
              <button className="btn" type="button" disabled={enregistrement} onClick={() => { setEdition(false); setErreurProfil(''); }}>
                Annuler
              </button>
            </div>
          </form>
        )}

        {peutChangerMotDePasse && (
          <form onSubmit={submit} style={{ marginTop: 24 }}>
            <h2 style={{ fontSize: 16 }}>Modifier mon mot de passe</h2>
            {error && <div role="alert" className="section-error">{error}</div>}
            {message && <div role="status" className="section-error" style={{ background: 'rgba(16,185,129,.12)' }}>{message}</div>}
            <label className="field" style={{ display: 'block', marginBottom: 12 }}>
              Mot de passe actuel
              <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
            </label>
            <label className="field" style={{ display: 'block', marginBottom: 12 }}>
              Nouveau mot de passe
              <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
            </label>
            <label className="field" style={{ display: 'block', marginBottom: 12 }}>
              Confirmer le nouveau mot de passe
              <input type="password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} style={{ width: '100%', marginTop: 6 }} />
            </label>
            <button className="btn primary" type="submit" disabled={loading}>
              {loading ? 'Modification…' : 'Modifier le mot de passe'}
            </button>
          </form>
        )}
      </section>
    </WorkspaceLayout>
  );
}
