import { useState, type FormEvent } from 'react';
import Modal from '../ui/Modal';
import {
  formaterTelephoneMadagascar,
  telephoneMadagascarValide,
} from '../../utils/telephoneMadagascar';
import {
  updateClientInstitutionnel,
  type ClientInstitutionnelItem,
  type MiseAJourClientInstitutionnel,
  type ResultatDolibarrClient,
} from '../../services/imports.api';

type Champ = 'nom' | 'nom_responsable' | 'contact' | 'adresse' | 'email';

const CHAMPS: Array<{ cle: Champ; libelle: string; large?: boolean; type?: string }> = [
  { cle: 'nom', libelle: "Nom de l'organisation *", large: true },
  { cle: 'nom_responsable', libelle: 'Nom du responsable' },
  { cle: 'contact', libelle: 'Contact (03X XX XXX XX)' },
  { cle: 'email', libelle: 'Email (identifiant de connexion)', type: 'email' },
  { cle: 'adresse', libelle: 'Adresse', large: true },
];

const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STYLE_CHAMP = {
  boxSizing: 'border-box' as const,
  width: '100%',
  padding: '8px 10px',
  border: '1px solid var(--line)',
  borderRadius: 7,
  background: 'var(--card-bg)',
  color: 'var(--ink)',
};

/**
 * Modification d'un client ministère (superadmin). Les champs vidés sont
 * effacés en base ; le contact est contrôlé et mis au format 03X XX XXX XX.
 */
export default function ClientMinistereEditModal({
  client,
  onClose,
  onSaved,
}: {
  client: ClientInstitutionnelItem;
  onClose: () => void;
  onSaved: (dolibarr?: ResultatDolibarrClient) => void;
}) {
  // Plusieurs comptes : la liste joint leurs emails, on édite le premier.
  const emailInitial = (client.email ?? '').split(',')[0]?.trim() ?? '';
  const [form, setForm] = useState<Record<Champ, string>>({
    nom: client.nom ?? '',
    nom_responsable: client.nom_responsable ?? '',
    contact: formaterTelephoneMadagascar(client.contact) ?? '',
    adresse: client.adresse ?? '',
    email: emailInitial,
  });
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState('');

  const modifier = (cle: Champ, valeur: string) => setForm((f) => ({ ...f, [cle]: valeur }));
  const contact = form.contact.trim();
  const contactInvalide = contact !== '' && !telephoneMadagascarValide(contact);
  const email = form.email.trim();
  const emailInvalide = email !== '' && !FORMAT_EMAIL.test(email);
  const vides = (Object.values(form) as string[]).filter((v) => v.trim() === '').length;
  const emailChange = email.toLowerCase() !== emailInitial.toLowerCase();

  const soumettre = (event: FormEvent) => {
    event.preventDefault();
    if (!form.nom.trim()) return setErreur("Le nom de l'organisation est obligatoire.");
    if (contactInvalide) return setErreur('Le contact doit être au format 03X XX XXX XX (ou fixe 020 XX XXX XX).');
    if (emailInvalide) return setErreur("L'adresse email n'est pas valide.");

    const vide = (v: string) => (v.trim() === '' ? null : v.trim());
    const donnees: MiseAJourClientInstitutionnel = {
      nom: form.nom.trim(),
      nom_responsable: vide(form.nom_responsable),
      contact: contact === '' ? null : formaterTelephoneMadagascar(contact),
      adresse: vide(form.adresse),
      // L'email n'est envoyé que s'il change : il porte la connexion du compte.
      ...(emailChange ? { email: vide(form.email) } : {}),
    };
    setEnregistrement(true);
    setErreur('');
    updateClientInstitutionnel(client.id, donnees)
      .then((resultat) => onSaved(resultat.dolibarr))
      .catch((e: unknown) => setErreur(e instanceof Error ? e.message : 'Modification impossible.'))
      .finally(() => setEnregistrement(false));
  };

  return (
    <Modal
      title={`Modifier le client ${client.nom}`}
      onClose={() => !enregistrement && onClose()}
      size="wide"
      closeOnBackdrop={false}
    >
      <form onSubmit={soumettre} style={{ display: 'grid', gap: 12 }}>
        {vides > 0 && (
          <p className="cell-secondary" style={{ margin: 0, color: '#b45309' }}>
            {vides} champ(s) encore vide(s) : ils resteront signalés dans les anomalies tant qu'ils ne sont pas complétés.
          </p>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
          {CHAMPS.map((champ) => (
            <label key={champ.cle} className="field" style={champ.large ? { gridColumn: '1 / -1' } : undefined}>
              {champ.libelle}
              <input
                type={champ.type ?? 'text'}
                value={form[champ.cle]}
                onChange={(e) => modifier(champ.cle, e.target.value)}
                onBlur={
                  champ.cle === 'contact'
                    ? () => modifier('contact', formaterTelephoneMadagascar(form.contact) ?? '')
                    : undefined
                }
                style={{
                  ...STYLE_CHAMP,
                  ...((champ.cle === 'contact' && contactInvalide) || (champ.cle === 'email' && emailInvalide)
                    ? { borderColor: '#dc2626' }
                    : {}),
                }}
              />
              {champ.cle === 'contact' && contactInvalide && (
                <span style={{ color: '#dc2626', fontSize: 12 }}>Format attendu : 03X XX XXX XX ou 020 XX XXX XX.</span>
              )}
            </label>
          ))}
        </div>
        {emailChange && emailInitial && (
          <p className="cell-secondary" style={{ margin: 0, color: '#b45309' }}>
            L'email sert d'identifiant de connexion : le compte ministère se connectera désormais avec « {email || '—'} ».
          </p>
        )}
        {erreur && (
          <p role="alert" style={{ margin: 0, color: 'var(--danger-text)' }}>
            {erreur}
          </p>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" disabled={enregistrement} onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn primary" disabled={enregistrement}>
            {enregistrement ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
