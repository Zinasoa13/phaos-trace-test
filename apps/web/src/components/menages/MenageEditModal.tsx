import { useState, type FormEvent } from 'react';
import Modal from '../ui/Modal';
import { REGIONS_MADAGASCAR } from '../../constants/regions-madagascar';
import { normaliserSexe } from '../../utils/normaliserSexe';
import {
  formaterTelephoneMadagascar,
  telephoneMadagascarValide,
} from '../../utils/telephoneMadagascar';
import { updateMenage, type MenageItem, type MiseAJourMenage } from '../../services/menages.api';

type ChampTexte = Exclude<keyof MiseAJourMenage, 'isan_ny_ao_an_trano' | 'lehibe' | 'ankizy'>;
type ChampNombre = 'isan_ny_ao_an_trano' | 'lehibe' | 'ankizy';
type Formulaire = Record<ChampTexte | ChampNombre, string>;

const texte = (...valeurs: Array<string | null | undefined>) =>
  valeurs.map((v) => v?.trim()).find(Boolean) ?? '';
const nombre = (...valeurs: Array<number | null | undefined>) => {
  const v = valeurs.find((x) => x !== null && x !== undefined);
  return v === undefined || v === null ? '' : String(v);
};

function formulaireInitial(m: MenageItem): Formulaire {
  const sexe = normaliserSexe(m.lahy_vavy || m.sexe).code;
  return {
    numero_ordre: texte(m.numero_ordre),
    anarana_sy_fanampiny_loham_pianakaviana: texte(
      m.anarana_sy_fanampiny_loham_pianakaviana,
      m.nom_chef_menage,
      m.nom,
    ),
    lahy_vavy: sexe === 'HOMME' ? 'L' : sexe === 'FEMME' ? 'V' : '',
    faritra: texte(m.faritra, m.region),
    distrika: texte(m.distrika, m.district),
    kaominina: texte(m.kaominina, m.commune),
    fokontany: texte(m.fokontany, m.village),
    asa_fanao: texte(m.asa_fanao, m.situation_professionnelle),
    type_foyer: texte(m.type_foyer),
    laharan_ny_karapanondro: texte(m.laharan_ny_karapanondro, m.cin),
    laharana_telefaonina: formaterTelephoneMadagascar(texte(m.laharana_telefaonina, m.telephone)) ?? '',
    adiresy_mazava: texte(m.adiresy_mazava, m.adresse),
    isan_ny_ao_an_trano: nombre(m.isan_ny_ao_an_trano, m.nombre_personnes),
    lehibe: nombre(m.lehibe, m.nombre_adultes),
    ankizy: nombre(m.ankizy, m.nombre_enfants),
    sonia: texte(m.sonia),
  };
}

const CHAMPS_TEXTE: Array<{ cle: ChampTexte; libelle: string; large?: boolean }> = [
  { cle: 'anarana_sy_fanampiny_loham_pianakaviana', libelle: 'Nom et prénoms du chef de ménage', large: true },
  { cle: 'distrika', libelle: 'District (Distrika)' },
  { cle: 'kaominina', libelle: 'Commune (Kaominina)' },
  { cle: 'fokontany', libelle: 'Fokontany' },
  { cle: 'asa_fanao', libelle: 'Profession (Asa fanao)' },
  { cle: 'type_foyer', libelle: 'Type de foyer' },
  { cle: 'laharan_ny_karapanondro', libelle: 'CIN' },
];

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
 * Modification d'un ménage (superadmin). Les champs vidés sont effacés en
 * base ; le téléphone est contrôlé et mis au format 03X XX XXX XX.
 */
export default function MenageEditModal({
  menage,
  onClose,
  onSaved,
}: {
  menage: MenageItem;
  onClose: () => void;
  onSaved: (menage: MenageItem) => void;
}) {
  const [form, setForm] = useState<Formulaire>(() => formulaireInitial(menage));
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState('');

  const modifier = (cle: keyof Formulaire, valeur: string) => setForm((f) => ({ ...f, [cle]: valeur }));
  const regions = REGIONS_MADAGASCAR.map((r) => r.nom);
  const regionHorsListe = form.faritra && !regions.includes(form.faritra);

  const telephone = form.laharana_telefaonina.trim();
  const telephoneInvalide = telephone !== '' && !telephoneMadagascarValide(telephone);
  const vides = (Object.entries(form) as Array<[keyof Formulaire, string]>).filter(
    ([cle, valeur]) =>
      cle !== 'sonia' &&
      cle !== 'numero_ordre' &&
      // Type de foyer contrôlé seulement pour les ménages importés depuis son ajout.
      (cle !== 'type_foyer' || menage.type_foyer_requis === true) &&
      valeur.trim() === '',
  ).length;

  const soumettre = (event: FormEvent) => {
    event.preventDefault();
    if (telephoneInvalide) {
      setErreur('Le numéro de téléphone doit être au format 03X XX XXX XX.');
      return;
    }
    const entier = (v: string) => (v.trim() === '' ? null : Number(v));
    const donnees: MiseAJourMenage = {
      ...form,
      laharana_telefaonina: telephone === '' ? null : formaterTelephoneMadagascar(telephone),
      isan_ny_ao_an_trano: entier(form.isan_ny_ao_an_trano),
      lehibe: entier(form.lehibe),
      ankizy: entier(form.ankizy),
    };
    setEnregistrement(true);
    setErreur('');
    updateMenage(menage.id, donnees)
      .then((enregistre) => onSaved(enregistre))
      .catch((e: unknown) => setErreur(e instanceof Error ? e.message : 'Modification impossible.'))
      .finally(() => setEnregistrement(false));
  };

  return (
    <Modal
      title={`Modifier le ménage ${menage.numero_serie ?? ''}`}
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
          <label className="field">
            N°
            <input value={form.numero_ordre} onChange={(e) => modifier('numero_ordre', e.target.value)} style={STYLE_CHAMP} />
          </label>
          {CHAMPS_TEXTE.map((champ) => (
            <label key={champ.cle} className="field" style={champ.large ? { gridColumn: 'span 2' } : undefined}>
              {champ.libelle}
              <input value={form[champ.cle]} onChange={(e) => modifier(champ.cle, e.target.value)} style={STYLE_CHAMP} />
            </label>
          ))}
          <label className="field">
            Sexe
            <select value={form.lahy_vavy} onChange={(e) => modifier('lahy_vavy', e.target.value)} style={STYLE_CHAMP}>
              <option value="">— Non précisé</option>
              <option value="V">♀ Femme (Vavy)</option>
              <option value="L">♂ Homme (Lahy)</option>
            </select>
          </label>
          <label className="field">
            Région (Faritra)
            <select value={form.faritra} onChange={(e) => modifier('faritra', e.target.value)} style={STYLE_CHAMP}>
              <option value="">— Non renseignée</option>
              {regionHorsListe && <option value={form.faritra}>{form.faritra}</option>}
              {regions.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Téléphone
            <input
              value={form.laharana_telefaonina}
              onChange={(e) => modifier('laharana_telefaonina', e.target.value)}
              onBlur={() => {
                const formate = formaterTelephoneMadagascar(form.laharana_telefaonina);
                if (formate) modifier('laharana_telefaonina', formate);
              }}
              placeholder="034 12 345 67"
              inputMode="tel"
              aria-invalid={telephoneInvalide}
              style={telephoneInvalide ? { ...STYLE_CHAMP, borderColor: '#dc2626' } : STYLE_CHAMP}
            />
            {telephoneInvalide && (
              <span style={{ color: '#dc2626', fontSize: 11 }}>Format attendu : 03X XX XXX XX</span>
            )}
          </label>
          <label className="field">
            Personnes
            <input type="number" min={0} value={form.isan_ny_ao_an_trano} onChange={(e) => modifier('isan_ny_ao_an_trano', e.target.value)} style={STYLE_CHAMP} />
          </label>
          <label className="field">
            Adultes (Lehibe)
            <input type="number" min={0} value={form.lehibe} onChange={(e) => modifier('lehibe', e.target.value)} style={STYLE_CHAMP} />
          </label>
          <label className="field">
            Enfants (Ankizy)
            <input type="number" min={0} value={form.ankizy} onChange={(e) => modifier('ankizy', e.target.value)} style={STYLE_CHAMP} />
          </label>
          <label className="field" style={{ gridColumn: '1 / -1' }}>
            Adresse détaillée
            <input value={form.adiresy_mazava} onChange={(e) => modifier('adiresy_mazava', e.target.value)} style={STYLE_CHAMP} />
          </label>
          <label className="field" style={{ gridColumn: '1 / -1' }}>
            Sonia (observations)
            <textarea value={form.sonia} onChange={(e) => modifier('sonia', e.target.value)} rows={2} style={STYLE_CHAMP} />
          </label>
        </div>
        {erreur && (
          <p role="alert" className="section-error" style={{ margin: 0 }}>
            {erreur}
          </p>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose} disabled={enregistrement}>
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
