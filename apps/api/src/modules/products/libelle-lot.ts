/**
 * Nomenclature d'un lot : « Modèle + Combustible » (ex. « Petit Modèle +
 * Charbon de bois »).
 *
 * Le combustible (`produits.combustible`) distingue réellement les lots d'un
 * même modèle. `aspects_techniques.type_foyer` n'est utilisé qu'en secours,
 * et seulement s'il ne répète pas le modèle (les imports y recopient souvent
 * le modèle, ce qui donnait « Petit Modèle + Petit Modèle »).
 */
export function typeFoyerLot(
  modele?: string | null,
  combustible?: string | null,
  typeFoyer?: string | null,
): string {
  const normaliser = (valeur?: string | null) => valeur?.trim().toLocaleLowerCase() ?? '';
  if (combustible?.trim()) return combustible.trim();
  if (typeFoyer?.trim() && normaliser(typeFoyer) !== normaliser(modele)) return typeFoyer.trim();
  return 'Non renseigné';
}

export function libelleLot(
  modele?: string | null,
  combustible?: string | null,
  typeFoyer?: string | null,
): string {
  return `${modele?.trim() || 'Non renseigné'} + ${typeFoyerLot(modele, combustible, typeFoyer)}`;
}
