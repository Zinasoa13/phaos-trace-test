import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Check, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, X } from 'lucide-react';
import TopBar from '../components/layout/TopBar';
import Footer from '../components/layout/Footer';
import { useAuthStore } from '../store/auth.store';
import { reinitialiserMotDePasse, verifierLienReinitialisation } from '../services/auth.api';

/** Délai avant le retour automatique à la page de connexion. */
const DELAI_REDIRECTION_S = 4;

type Etape = 'verification' | 'formulaire' | 'invalide' | 'succes';

const REGLES = [
  { id: 'longueur', libelle: 'Au moins 8 caractères', test: (v: string) => v.length >= 8 },
  { id: 'lettre', libelle: 'Au moins une lettre', test: (v: string) => /[A-Za-zÀ-ÿ]/.test(v) },
  { id: 'chiffre', libelle: 'Au moins un chiffre', test: (v: string) => /\d/.test(v) },
];

const carte: CSSProperties = {
  width: '100%',
  maxWidth: 440,
  background: 'var(--surface, #1e2235)',
  border: '1px solid var(--border, #2a2f47)',
  borderRadius: 14,
  padding: '36px 30px',
  boxShadow: '0 12px 40px rgba(0,0,0,0.3)',
};

const champ: CSSProperties = {
  width: '100%',
  padding: '10px 40px 10px 38px',
  borderRadius: 8,
  border: '1px solid var(--border, #2a2f47)',
  background: 'var(--bg, #131622)',
  color: 'var(--fg, #e2e8f0)',
  fontSize: 14,
  boxSizing: 'border-box',
  outline: 'none',
};

const libelle: CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--muted, #8892a4)',
  marginBottom: 6,
};

const boutonPrincipal = (desactive: boolean): CSSProperties => ({
  width: '100%',
  padding: '11px',
  borderRadius: 8,
  border: 'none',
  background: desactive ? 'rgba(249,115,22,0.55)' : 'var(--orange, #f97316)',
  color: '#fff',
  fontSize: 14,
  fontWeight: 700,
  cursor: desactive ? 'not-allowed' : 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  transition: 'background 0.2s',
});

const lienSecondaire: CSSProperties = {
  background: 'none',
  border: 'none',
  cursor: 'pointer',
  color: 'var(--muted, #8892a4)',
  fontSize: 12.5,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: 0,
};

function ChampMotDePasse({
  id,
  label,
  valeur,
  onChange,
  autoFocus,
}: {
  id: string;
  label: string;
  valeur: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div style={{ marginBottom: 16 }}>
      <label htmlFor={id} style={libelle}>{label}</label>
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted, #8892a4)', display: 'flex' }}>
          <Lock size={16} />
        </span>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          autoFocus={autoFocus}
          value={valeur}
          onChange={(e) => onChange(e.target.value)}
          placeholder="••••••••"
          style={champ}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted, #8892a4)', display: 'flex', padding: 4 }}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );
}

/**
 * Page ouverte depuis le lien reçu par e-mail : création du nouveau mot de
 * passe, puis retour automatique à la connexion (toutes les sessions du compte
 * ont été fermées côté serveur).
 */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const tokenRef = useRef(params.get('token') ?? '');

  const [etape, setEtape] = useState<Etape>('verification');
  const [emailMasque, setEmailMasque] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [compteARebours, setCompteARebours] = useState(DELAI_REDIRECTION_S);

  // Le jeton est retiré de la barre d'adresse (historique, partage d'écran).
  useEffect(() => {
    if (params.get('token')) window.history.replaceState(null, '', window.location.pathname);
  }, [params]);

  useEffect(() => {
    let actif = true;
    if (!tokenRef.current) {
      setErreur('Lien incomplet. Ouvrez le lien reçu par e-mail ou faites une nouvelle demande.');
      setEtape('invalide');
      return undefined;
    }
    verifierLienReinitialisation(tokenRef.current)
      .then(({ email }) => {
        if (!actif) return;
        setEmailMasque(email);
        setEtape('formulaire');
      })
      .catch((err: unknown) => {
        if (!actif) return;
        setErreur(err instanceof Error ? err.message : 'Ce lien de modification est invalide ou a expiré.');
        setEtape('invalide');
      });
    return () => { actif = false; };
  }, []);

  const allerConnexion = () => navigate('/login', { replace: true, state: { passwordReset: true } });

  useEffect(() => {
    if (etape !== 'succes') return undefined;
    if (compteARebours <= 0) {
      allerConnexion();
      return undefined;
    }
    const t = setTimeout(() => setCompteARebours((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etape, compteARebours]);

  const reglesOk = REGLES.every((r) => r.test(motDePasse));
  const identiques = confirmation.length > 0 && confirmation === motDePasse;
  const valide = reglesOk && identiques;

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    if (!reglesOk) {
      setErreur('Le mot de passe ne respecte pas encore toutes les règles.');
      return;
    }
    if (!identiques) {
      setErreur('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setEnvoi(true);
    try {
      await reinitialiserMotDePasse(tokenRef.current, motDePasse);
      // La session éventuellement ouverte dans ce navigateur est révoquée côté
      // serveur : on nettoie aussi l'état local avant de renvoyer à la connexion.
      if (useAuthStore.getState().isAuthenticated) await useAuthStore.getState().logout();
      setMotDePasse('');
      setConfirmation('');
      setEtape('succes');
    } catch (err: unknown) {
      setErreur(err instanceof Error ? err.message : "Le mot de passe n'a pas pu être modifié.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <>
      <TopBar tag="· Nouveau mot de passe" />
      <div style={{ minHeight: 'calc(100vh - 140px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px' }}>
        <div style={carte}>
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 12,
                background: etape === 'succes' ? 'rgba(34,197,94,0.12)' : 'rgba(249,115,22,0.12)',
                border: `1px solid ${etape === 'succes' ? 'rgba(34,197,94,0.3)' : 'rgba(249,115,22,0.3)'}`,
                color: etape === 'succes' ? '#22c55e' : 'var(--orange, #f97316)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              {etape === 'succes' ? <CheckCircle2 size={26} /> : <KeyRound size={26} />}
            </div>
            <h1 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px 0', letterSpacing: '-0.02em' }}>
              {etape === 'succes' ? 'Mot de passe modifié' : 'Créer un nouveau mot de passe'}
            </h1>
            {etape === 'formulaire' && emailMasque && (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted, #8892a4)' }}>Compte : {emailMasque}</p>
            )}
          </div>

          {etape === 'verification' && (
            <p role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13, color: 'var(--muted, #8892a4)' }}>
              <Loader2 size={16} style={{ animation: 'psearch-spin 1s linear infinite' }} /> Vérification du lien…
            </p>
          )}

          {etape === 'invalide' && (
            <div style={{ textAlign: 'center' }}>
              <div role="alert" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '12px 14px', marginBottom: 20, color: '#f87171', fontSize: 13, display: 'flex', gap: 10, textAlign: 'left' }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ lineHeight: 1.45 }}>{erreur}</span>
              </div>
              <button type="button" onClick={() => navigate('/login', { replace: true })} style={boutonPrincipal(false)}>
                <ArrowLeft size={16} /> Retour à la connexion
              </button>
            </div>
          )}

          {etape === 'formulaire' && (
            <form onSubmit={soumettre} noValidate>
              {erreur && (
                <div role="alert" style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: 8, padding: '11px 13px', marginBottom: 16, color: '#f87171', fontSize: 13, display: 'flex', gap: 10 }}>
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span style={{ lineHeight: 1.4 }}>{erreur}</span>
                </div>
              )}

              <ChampMotDePasse id="nouveau-mdp" label="Nouveau mot de passe" valeur={motDePasse} onChange={(v) => { setMotDePasse(v); setErreur(null); }} autoFocus />
              <ChampMotDePasse id="confirmation-mdp" label="Confirmer le nouveau mot de passe" valeur={confirmation} onChange={(v) => { setConfirmation(v); setErreur(null); }} />

              <ul aria-label="Règles du mot de passe" style={{ listStyle: 'none', margin: '0 0 22px', padding: 0, display: 'grid', gap: 6 }}>
                {[...REGLES.map((r) => ({ id: r.id, libelle: r.libelle, ok: r.test(motDePasse) })), { id: 'identiques', libelle: 'Les deux saisies sont identiques', ok: identiques }].map((r) => (
                  <li key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: r.ok ? '#22c55e' : 'var(--muted, #8892a4)', transition: 'color .2s' }}>
                    {r.ok ? <Check size={14} /> : <X size={14} style={{ opacity: 0.6 }} />}
                    {r.libelle}
                  </li>
                ))}
              </ul>

              <button type="submit" disabled={envoi || !valide} style={boutonPrincipal(envoi || !valide)}>
                <KeyRound size={16} />
                {envoi ? 'Modification en cours…' : 'Modifier le mot de passe'}
              </button>

              <div style={{ marginTop: 18, textAlign: 'center' }}>
                <button type="button" onClick={() => navigate('/login', { replace: true })} style={lienSecondaire}>
                  <ArrowLeft size={14} /> Retour à la connexion
                </button>
              </div>
            </form>
          )}

          {etape === 'succes' && (
            <div role="status" style={{ textAlign: 'center' }}>
              <p style={{ margin: '0 0 8px', fontSize: 13.5, lineHeight: 1.55 }}>
                Votre nouveau mot de passe est enregistré. Par sécurité, toutes vos sessions ouvertes ont été fermées.
              </p>
              <p style={{ margin: '0 0 22px', fontSize: 12.5, color: 'var(--muted, #8892a4)' }}>
                Redirection vers la connexion dans {compteARebours} s…
              </p>
              <button type="button" onClick={allerConnexion} style={boutonPrincipal(false)}>
                Se connecter maintenant
              </button>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
