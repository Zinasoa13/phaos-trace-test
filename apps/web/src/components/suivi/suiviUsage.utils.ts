import type { Tone } from '../ui/Badge';

/** Suivi d'usage SAV tel que renvoyé pour un acheteur ou un ménage. */
export interface SuiviUsageResume {
  id: string;
  date_suivi: string;
  categorie_suivi: 'utilisation' | 'incident';
  detail_utilisation: string | null;
  detail_incident: string | null;
  satisfaction_etoiles: number;
  sensibilisation_realisee: boolean;
  numero_serie: string | null;
  agent_nom: string | null;
}

export type FiltreSuivi = 'tous' | 'suivis' | 'jamais' | 'incidents';

export const OPTIONS_FILTRE_SUIVI: Array<{ value: FiltreSuivi; label: string }> = [
  { value: 'tous', label: "Tous (suivi d'usage)" },
  { value: 'suivis', label: 'Suivis (SAV)' },
  { value: 'jamais', label: 'Jamais suivis' },
  { value: 'incidents', label: 'Avec incident' },
];

/** Applique le filtre de suivi d'usage à une liste de suivis. */
export function correspondFiltreSuivi(suivis: SuiviUsageResume[], filtre: FiltreSuivi): boolean {
  if (filtre === 'suivis') return suivis.length > 0;
  if (filtre === 'jamais') return suivis.length === 0;
  if (filtre === 'incidents') return suivis.some((s) => s.categorie_suivi === 'incident');
  return true;
}

const LIBELLES_DETAIL: Record<string, string> = {
  utilise_regulierement_partiellement: 'Utilisé régulièrement / partiellement',
  mauvaises_pratiques: "Mauvaises pratiques d'usage",
  jamais_utilise: 'Jamais utilisé',
  casse: 'Casse',
  defaut_fabrication: 'Défaut de fabrication',
  inadaptation_marmites_locales: 'Inadaptation aux marmites locales',
  poignee_desserree: 'Poignée desserrée',
  allumage_difficile: 'Allumage difficile',
};

/** Incident (rouge), non utilisé / mauvaises pratiques (orange), bon usage (vert). */
export function etatSuivi(suivi: SuiviUsageResume): { tone: Tone; libelle: string } {
  if (suivi.categorie_suivi === 'incident') {
    return {
      tone: 'red',
      libelle: `Incident · ${LIBELLES_DETAIL[suivi.detail_incident ?? ''] ?? 'non précisé'}`,
    };
  }
  const detail = suivi.detail_utilisation ?? '';
  return {
    tone: detail === 'utilise_regulierement_partiellement' ? 'green' : 'amber',
    libelle: LIBELLES_DETAIL[detail] ?? 'Utilisation',
  };
}
