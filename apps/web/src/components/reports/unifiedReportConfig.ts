/** Constantes et formateurs partagés par les vues du rapport unifié. */

export interface ReportSerie {
  label: string;
  color: string;
}

export interface ReportBarSerie {
  key: string;
  label: string;
  color: string;
}

export const LABELS_KPI: Record<string, string> = {
  ventes_effectuees: 'Ventes effectuées',
  chiffre_affaires_encaisse: 'Chiffre d’affaires encaissé',
  menages_total_vente: 'Ménages (vente)',
  menages_statut_vente_validee: 'Ménages avec vente validée',
  revendeurs_enregistres: 'Revendeurs enregistrés',
  sav_retours: 'Retours SAV',
  sav_rebuts: 'Rebuts SAV',
  sav_incidents: 'Incidents signalés',
  distributions_effectuees: 'Distributions effectuées',
  recettes_declarees_subventionnees: 'Recettes déclarées (subventionné)',
  menages_total_distribution: 'Ménages (distribution)',
  menages_statut_distribution_validee: 'Ménages avec distribution validée',
  ecart_distribution_quota: 'Écart au quota projet',
  taux_atteinte_quota: 'Taux d’atteinte du quota (%)',
  quota_foyers: 'Quota de foyers',
  region: 'Région',
};

const KPI_MONETAIRES = new Set([
  'chiffre_affaires_encaisse',
  'recettes_declarees_subventionnees',
]);

const KPI_POURCENTAGE = new Set(['taux_atteinte_quota']);

export function formaterValeurKpi(cle: string, valeur: number): string {
  const nombre = Number.isFinite(valeur) ? valeur : 0;
  if (KPI_MONETAIRES.has(cle)) {
    return `${nombre.toLocaleString('fr-FR')} Ar`;
  }
  if (KPI_POURCENTAGE.has(cle)) {
    return `${nombre.toLocaleString('fr-FR')} %`;
  }
  return nombre.toLocaleString('fr-FR');
}
