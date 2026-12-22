// ============================================================================
// ÉNUMÉRATIONS DES RÔLES ET ORGANISATIONS
// ============================================================================

export enum RoleName {
  SUPERADMIN = 'SUPERADMIN',
  RESPONSABLE_ENTREPRISE = 'RESPONSABLE_ENTREPRISE',
  RESPONSABLE_PRODUIT = 'RESPONSABLE_PRODUIT',
  AGENT_TERRAIN = 'AGENT_TERRAIN',
  MINISTERE = 'MINISTERE',
  BAILLEUR = 'BAILLEUR',
  REVENDEUR = 'REVENDEUR',
}

export enum SystemRole {
  SUPERADMIN = 'SUPERADMIN',
  RESPONSABLE_ENTREPRISE = 'RESPONSABLE_ENTREPRISE',
  RESPONSABLE_PRODUIT = 'RESPONSABLE_PRODUIT',
  AGENT_TERRAIN = 'AGENT_TERRAIN',
  MINISTERE = 'MINISTERE',
  BAILLEUR = 'BAILLEUR',
}

export enum AgentType {
  INTERNE = 'INTERNE',
  REVENDEUR = 'REVENDEUR',
  DISTRIBUTEUR = 'DISTRIBUTEUR',
}

export enum OrganizationType {
  PHAOS = 'PHAOS',
  ENTREPRISE = 'ENTREPRISE',
  MINISTERE = 'MINISTERE',
  BAILLEUR = 'BAILLEUR',
  REVENDEUR = 'REVENDEUR',
  DISTRIBUTEUR = 'DISTRIBUTEUR',
}

// ============================================================================
// MODÈLES UTILISATEUR (FRANÇAIS & ANGLAIS)
// ============================================================================

/**
 * Interface normalisée selon le diagramme de classes et la tâche 1.1
 */
export interface Utilisateur {
  id: string;
  nom_utilisateur: string;
  email: string;
  mot_de_passe_hash?: string;
  role: RoleName | SystemRole | string;
  sous_role?: string;
  dolibarr_tiers_id?: string | null;
  est_actif: boolean;
  date_creation: string | Date;
  // Aliases optionnels
  username?: string;
  isActive?: boolean;
}

/**
 * Interface étendue pour la compatibilité avec le backend NestJS
 */
export interface User extends Utilisateur {
  username: string;
  passwordHash?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  isActive: boolean;
  isSuspended?: boolean;
  agentType?: AgentType;
  roleId: string;
  subRole?: string;
  dolibarrTiersId?: string | null;
  organizationId?: string;
  lastLoginAt?: string | Date;
  createdAt: string | Date;
  updatedAt?: string | Date;
}

// ============================================================================
// DTOS UTILISATEURS
// ============================================================================

export interface CreateUserPayload {
  nom_utilisateur?: string;
  username?: string;
  email: string;
  mot_de_passe?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  roleId?: string;
  role?: RoleName | string;
  sous_role?: string;
  subRole?: string;
  dolibarr_tiers_id?: string;
  dolibarrTiersId?: string;
  organizationId?: string;
  agentType?: AgentType;
}

export interface UpdateUserPayload {
  email?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  roleId?: string;
  subRole?: string;
  sous_role?: string;
  dolibarrTiersId?: string;
  dolibarr_tiers_id?: string;
  organizationId?: string;
  agentType?: AgentType;
  isActive?: boolean;
  est_actif?: boolean;
  isSuspended?: boolean;
}

// ============================================================================
// HELPERS
// ============================================================================

export function getRoleLabel(role: RoleName | SystemRole | string): string {
  switch (role) {
    case RoleName.SUPERADMIN:
      return 'Super Administrateur';
    case RoleName.RESPONSABLE_ENTREPRISE:
      return "Responsable d'Entreprise";
    case RoleName.RESPONSABLE_PRODUIT:
      return 'Responsable Produit / Stock';
    case RoleName.AGENT_TERRAIN:
      return 'Agent Terrain';
    case RoleName.MINISTERE:
      return 'Ministère / Régulateur';
    case RoleName.BAILLEUR:
      return 'Bailleur de Fonds';
    default:
      return String(role);
  }
}

export function isUserActive(user: Partial<User | Utilisateur>): boolean {
  if (user.est_actif !== undefined) return user.est_actif;
  if (user.isActive !== undefined) return user.isActive;
  return true;
}

// ============================================================================
// PRODUITS
// ============================================================================

export interface Product {
  id: string;
  sku: string;
  name: string;
  createdAt: string;
}

// ============================================================================
// MÉNAGES & IMPORT MÉNAGES
// ============================================================================

export type CodeSexe = 'FEMME' | 'HOMME' | 'INCONNU';
export type SymboleSexe = '♀' | '♂' | '—';
export type CanalMenage = 'non-définis' | 'vente' | 'distribution';

export interface MenageDto {
  id: string;
  numero_ordre?: string | null;
  numero_serie?: string | null;
  nom_chef_menage: string;
  nom?: string | null;
  anarana_sy_fanampiny_loham_pianakaviana?: string | null;
  sexe?: SymboleSexe | string | null;
  lahy_vavy?: SymboleSexe | string | null;
  region?: string | null;
  faritra?: string | null;
  district?: string | null;
  distrika?: string | null;
  commune?: string | null;
  kaominina?: string | null;
  village?: string | null;
  fokontany?: string | null;
  cin?: string | null;
  laharan_ny_karapanondro?: string | null;
  telephone?: string | null;
  laharana_telefaonina?: string | null;
  adresse?: string | null;
  adiresy_mazava?: string | null;
  canal?: CanalMenage;
  date_creation: string | Date;
}

export interface ImportMenagesResponseDto {
  import_id: string;
  nom_fichier: string;
  total_lignes: number;
  menages_crees: number;
  menages_lies_ou_mis_a_jour: number;
  lignes_invalides: number;
}

// ============================================================================
// VÉRIFICATION DES MOUVEMENTS & ANOMALIES
// ============================================================================

export type TypeMouvementVerification =
  | 'VENTE'
  | 'DISTRIBUTION'
  | 'RETOUR'
  | 'REBUT';

export type StatutMetierMouvement =
  | 'vendu'
  | 'distribue'
  | 'retourne'
  | 'rebut';

export type StatutVerification = StatutMetierMouvement | 'anomalie';

export interface AnomalieMouvement {
  id: string;
  type_anomalie: string;
  type_libelle: string;
  description: string;
  gravite: string;
  niveau_gravite: string;
  couleur: string;
  statut: string;
  active: boolean;
  bloquante: boolean;
  date_detection: string;
  date_resolution?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ProduitMouvement {
  id: string | null;
  numero_serie: string | null;
  modele: string | null;
  categorie: string | null;
  code_qr: string | null;
  code_qr_id: string | null;
  statut_qr: string | null;
  lot: string | null;
  entrepot: string | null;
}

export interface ActeurMouvement {
  id: string | null;
  nom: string;
  role?: string | null;
}

export interface MouvementVerification {
  id: string;
  source_id: string;
  type: TypeMouvementVerification;
  type_libelle: string;
  canal: string | null;
  canal_libelle: string | null;
  date: string;
  region: string | null;
  adresse: string | null;
  agent: ActeurMouvement | null;
  revendeur: ActeurMouvement | null;
  menage: ActeurMouvement | null;
  entrepot: ActeurMouvement | null;
  motif: string | null;
  facture_paiement_url: string | null;
  preuve_disponible: boolean;
  qr_inconnu: boolean;
  qr_doublon: boolean;
  facture_manquante: boolean;
  produit: ProduitMouvement;
  statut_metier: StatutMetierMouvement;
  statut: StatutVerification;
  statut_libelle: string;
  bloque: boolean;
  anomalies: AnomalieMouvement[];
}

export interface ReponseMouvementsVerification {
  items: MouvementVerification[];
  total: number;
  page: number;
  limit: number;
  compteurs: {
    total: number;
    ventes: number;
    distributions: number;
    retours: number;
    rebuts: number;
    anomalies: number;
    bloques: number;
  };
}
