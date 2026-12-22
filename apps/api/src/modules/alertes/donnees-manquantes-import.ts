/**
 * Rapport des données manquantes d'un import (produits, ménages, clients),
 * établi juste après le chargement et l'analyse du fichier. Il est renvoyé
 * dans la réponse de l'import (affiché immédiatement) et diffusé par
 * l'événement `EVENEMENT_DONNEES_MANQUANTES` (alerte au superadmin). Chaque
 * élément a aussi son anomalie détaillée dans la table des anomalies.
 */
export const EVENEMENT_DONNEES_MANQUANTES = 'import.donnees_manquantes';

export type CategorieImport = 'PRODUITS' | 'MENAGES' | 'CLIENTS';

export interface ElementDonneesManquantes {
  /** Qui est concerné : produit (modèle, lot, n° de série), ménage ou client. */
  reference: string;
  /** Champs vides (ou invalides, précisé dans le libellé). */
  champs: string[];
}

export interface RapportDonneesManquantes {
  categorie: CategorieImport;
  import_id: string;
  nom_fichier: string;
  /** Nombre d'éléments importés (produits : lots / lignes du fichier). */
  total_elements: number;
  elements: ElementDonneesManquantes[];
}

/** Ne garde que les éléments ayant au moins un champ manquant. */
export function rapportDonneesManquantes(
  base: Omit<RapportDonneesManquantes, 'elements'>,
  elements: ElementDonneesManquantes[],
): RapportDonneesManquantes {
  return { ...base, elements: elements.filter((e) => e.champs.length > 0) };
}
