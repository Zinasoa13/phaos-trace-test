/**
 * Interface du gateway Dolibarr — Couche domain
 * Définit le contrat d'accès à l'API Dolibarr pour les tiers (thirdparties)
 */

/** Données minimales requises pour créer un tiers dans Dolibarr */
export interface CreateTiersDto {
  /** Raison sociale / nom du tiers */
  name: string;

  /** 1 = client, 2 = prospect, 0 = ni l'un ni l'autre */
  client: number;

  /** 1 = fournisseur, 0 = non fournisseur */
  fournisseur: number;

  /** Code client (optionnel, Dolibarr peut le générer) */
  code_client?: string;

  /** Adresse postale */
  address?: string;

  /** Code postal */
  zip?: string;

  /** Ville */
  town?: string;

  /** Code pays (ex: 134 pour Madagascar) */
  country_id?: number;

  /** Numéro de téléphone */
  phone?: string;

  /** Statut du tiers : 1 = en activité, 0 = clos */
  status?: number;

  /** Adresse email */
  email?: string;

  /** Forme juridique (champ métier Dolibarr / array_options) */
  forme_juridique?: string;

  /** Secteur d'activité (array_options Dolibarr) */
  activite?: string;

  /** Nom du responsable de l'entreprise (array_options Dolibarr) */
  responsable_nom?: string;

  /** Champs personnalisés Dolibarr (ex : `options_activite`) */
  array_options?: Record<string, string | number>;

  /** Note publique du tiers (utilisée pour le responsable) */
  note_public?: string;

  /** Champs additionnels libres */
  [key: string]: unknown;
}

/** Données d'une entreprise PHAOS à synchroniser dans le module Tiers Dolibarr. */
export interface SynchroniserEntrepriseDto {
  /** Raison sociale (`nom`) */
  nom: string;

  /** Forme juridique (`forme juridique`) */
  formeJuridique?: string;

  /** Siège social (`siege social`) */
  siegeSocial?: string;

  /** Activité de l'entreprise */
  activite?: string;

  /** Nom du responsable entreprise */
  responsableNom?: string;

  /** Contact du responsable entreprise */
  contactResponsable?: string;

  /** Email de l'entreprise / du responsable */
  email?: string;

  /** Type de tiers Dolibarr (défaut : `entreprise`) */
  typeClient?: string;

  codePostal?: string;
  ville?: string;
}

/** Type de tiers PHAOS impliqué dans un projet (ministère ou bailleur). */
export type TypeTiersProjet = 'ministere' | 'bailleur';

/**
 * Paramètres de récupération/création d'un tiers Dolibarr rattaché à un
 * projet PHAOS et à sa distribution.
 */
export interface LienTiersProjetDto {
  /** Rôle du tiers dans le projet */
  typeTiers: TypeTiersProjet;
  /** Nom du ministère ou du bailleur */
  nom: string;
  /** Identifiant PHAOS du ministère / bailleur (organization) */
  identifiantPhaos?: string;
  /** Identifiant Dolibarr connu, si le tiers a déjà été synchronisé */
  identifiantDolibarr?: string;
  /** Identifiant du projet PHAOS à associer */
  projetId?: string;
  /** Identifiants de tous les projets portés par l'institution */
  projetIds?: string[];
  /** Titre du projet, repris dans la note publique Dolibarr */
  titreProjet?: string;
  /** Régions couvertes par les projets portés par l'institution */
  regions?: string[];
  /** Identifiant de la distribution concernée */
  distributionId?: string;
}

/** Représentation simplifiée d'un tiers Dolibarr retourné par l'API */
export interface TiersDolibarr {
  /** Identifiant interne Dolibarr */
  id: string;

  /** Raison sociale */
  name: string;

  /** Code client */
  code_client: string;

  /** 1 = client, 0 = non */
  client: string;

  /** 1 = fournisseur, 0 = non */
  fournisseur: string;

  /** Adresse */
  address: string;

  /** Code postal */
  zip: string;

  /** Ville */
  town: string;

  /** Email */
  email: string;

  /** Téléphone */
  phone: string;

  /** Statut (1 = actif, 0 = inactif) */
  status: string;
}

/** Contrat du gateway Dolibarr pour les opérations sur les tiers */
export interface IDolibarrGateway {
  /**
   * Recherche des tiers par nom dans Dolibarr
   * @param nom - Nom ou raison sociale à rechercher
   * @returns Liste des tiers correspondants
   */
  rechercherTiers(nom: string): Promise<TiersDolibarr[]>;

  /**
   * Récupère un tiers par son identifiant Dolibarr
   * @param id - Identifiant du tiers
   * @returns Le tiers trouvé
   */
  getTiers(id: string): Promise<TiersDolibarr>;

  /**
   * Crée un nouveau tiers dans Dolibarr
   * @param data - Données du tiers à créer
   * @returns L'identifiant du tiers créé
   */
  creerTiers(data: CreateTiersDto): Promise<string>;

  /**
   * Met à jour un tiers existant dans Dolibarr
   * @param id - Identifiant du tiers
   * @param data - Champs à mettre à jour
   * @returns L'identifiant du tiers mis à jour
   */
  modifierTiers(id: string, data: Partial<CreateTiersDto>): Promise<string>;

  /**
   * Synchronise un tiers : le recherche d'abord par nom,
   * le crée s'il n'existe pas, et retourne son identifiant
   * @param nom - Raison sociale
   * @param typeClient - Type de client (client, fournisseur, prospect)
   * @param details - Coordonnées et informations complémentaires
   * @returns L'identifiant du tiers Dolibarr
   */
  synchroniserTiers(
    nom: string,
    typeClient: string,
    details?: Partial<CreateTiersDto>,
  ): Promise<string>;

  /**
   * Mappe et synchronise une entreprise PHAOS vers le module Tiers Dolibarr
   * @returns L'identifiant Dolibarr (`dolibarr_tiers_id`)
   */
  synchroniserEntreprise(dto: SynchroniserEntrepriseDto): Promise<string>;

  /**
   * Récupère (ou crée) le tiers Dolibarr d'un ministère/bailleur puis le lie
   * au projet et à la distribution via les champs personnalisés Dolibarr.
   * @returns Le tiers Dolibarr lié au projet
   */
  recupererOuLierTiersProjet(dto: LienTiersProjetDto): Promise<TiersDolibarr>;
}

/** Token d'injection pour le gateway Dolibarr */
export const DOLIBARR_GATEWAY = Symbol('DOLIBARR_GATEWAY');
