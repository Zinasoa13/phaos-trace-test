import { RoleName } from '../../../common/enums';

/**
 * Statuts possibles d'un abonnement client dans SYSTEME PHAOS (cycle de 30 jours).
 */
export enum StatutAbonnement {
  ACTIF = 'actif',
  EXPIREE = 'expiree',
  SUSPENDU = 'suspendu',
}

/**
 * Rôles soumis au système d'abonnement client d'un mois (Tâche 1.2).
 * Exclut notamment SUPERADMIN, RESPONSABLE_PRODUIT et AGENT_TERRAIN (acteur indépendant).
 */
export const ROLES_ELIGIBLES_ABONNEMENT: readonly RoleName[] = [
  RoleName.RESPONSABLE_ENTREPRISE,
  RoleName.MINISTERE,
];

/**
 * Vérifie si un rôle donné déclenche l'activation automatique d'un abonnement client.
 */
export function estRoleEligibleAbonnement(roleName: RoleName | string): boolean {
  return ROLES_ELIGIBLES_ABONNEMENT.includes(roleName as RoleName);
}

/** Durée standard d'un cycle d'abonnement client (1 mois = 30 jours). */
export const DUREE_ABONNEMENT_JOURS = 30;

/** Nombre de millisecondes dans une journée standard. */
export const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

/**
 * Calcule la date d'expiration d'un abonnement à partir de sa date de début (+30 jours par défaut).
 */
export function calculerDateExpirationAbonnement(
  dateDebut: Date,
  dureeJours: number = DUREE_ABONNEMENT_JOURS,
): Date {
  const debut = new Date(dateDebut.getTime());
  return new Date(debut.getTime() + dureeJours * MS_PAR_JOUR);
}

/**
 * Calcule le pourcentage de validité restant sur le cycle d'abonnement
 * (valeur bornée entre 0 et 100, arrondie à 2 décimales).
 */
export function calculerPourcentageRestantAbonnement(
  dateDebut: Date,
  dateExpiration: Date,
  referenceDate: Date = new Date(),
): number {
  const debutMs = new Date(dateDebut).getTime();
  const expirationMs = new Date(dateExpiration).getTime();
  const maintenantMs = referenceDate.getTime();

  if (Number.isNaN(debutMs) || Number.isNaN(expirationMs) || Number.isNaN(maintenantMs)) {
    return 0;
  }
  if (expirationMs <= debutMs || maintenantMs >= expirationMs) {
    return 0;
  }
  if (maintenantMs <= debutMs) {
    return 100;
  }

  const dureeTotale = expirationMs - debutMs;
  const tempsRestant = expirationMs - maintenantMs;
  const pourcentage = (tempsRestant / dureeTotale) * 100;

  return Math.round(Math.max(0, Math.min(100, pourcentage)) * 100) / 100;
}

/**
 * Indique si un abonnement est actif et non expiré à la date de référence.
 */
export function estAbonnementActifEtValide(
  statut: StatutAbonnement,
  dateExpiration: Date,
  referenceDate: Date = new Date(),
): boolean {
  const expirationMs = new Date(dateExpiration).getTime();
  if (Number.isNaN(expirationMs)) {
    return false;
  }
  return (
    statut === StatutAbonnement.ACTIF &&
    referenceDate.getTime() < expirationMs
  );
}
