/**
 * Nom affiché d'un utilisateur connecté : « Prénom Nom » tels qu'enregistrés
 * dans son profil (ex. « Antsiva Andria »). Si le prénom et le nom sont
 * identiques (comptes importés avec un seul mot), il n'apparaît qu'une fois.
 * Repli sur l'email, puis sur l'identifiant technique, si aucun nom n'existe.
 */
export function nomAffiche(
  user?: { prenom?: string | null; nom?: string | null; email?: string | null; nom_utilisateur?: string | null } | null,
): string {
  const prenom = user?.prenom?.trim() ?? '';
  const nom = user?.nom?.trim() ?? '';
  const complet = !prenom
    ? nom
    : !nom || nom.toLowerCase() === prenom.toLowerCase()
      ? prenom
      : `${prenom} ${nom}`;
  return complet || user?.email?.trim() || user?.nom_utilisateur?.trim() || '';
}
