import { Injectable, Logger } from '@nestjs/common';
import {
  IDolibarrGateway,
  CreateTiersDto,
  TiersDolibarr,
  DOLIBARR_GATEWAY,
  SynchroniserEntrepriseDto,
  LienTiersProjetDto,
} from '../domain/dolibarr-gateway.interface';
import { DolibarrApiClient } from '../infrastructure/dolibarr-api.client';

/**
 * Type de client PHAOS → mapping Dolibarr
 *
 * Dolibarr utilise :
 * - client = 1 → Client
 * - client = 2 → Prospect
 * - client = 0 → Ni client ni prospect
 * - fournisseur = 1 → Fournisseur
 * - fournisseur = 0 → Pas fournisseur
 */
const messageErreur = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const TYPE_CLIENT_MAP: Record<string, { client: number; fournisseur: number }> = {
  client: { client: 1, fournisseur: 0 },
  fournisseur: { client: 0, fournisseur: 1 },
  prospect: { client: 2, fournisseur: 0 },
  client_fournisseur: { client: 1, fournisseur: 1 },
  entreprise: { client: 1, fournisseur: 0 },
  bailleur: { client: 0, fournisseur: 0 },
  ministere: { client: 1, fournisseur: 0 },
};

/**
 * Service applicatif de synchronisation des tiers avec Dolibarr.
 *
 * Implémente le contrat `IDolibarrGateway` et orchestre :
 * - La recherche de tiers existants par nom (dédoublonnage)
 * - La création de nouveaux tiers si aucun doublon n'est trouvé
 * - La gestion sécurisée des erreurs (jamais de crash non géré)
 */
@Injectable()
export class TiersDolibarrService implements IDolibarrGateway {
  private readonly logger = new Logger(TiersDolibarrService.name);

  constructor(private readonly dolibarrClient: DolibarrApiClient) {}

  /**
   * Recherche des tiers par nom dans Dolibarr
   */
  async rechercherTiers(nom: string): Promise<TiersDolibarr[]> {
    this.logger.log(`Recherche de tiers Dolibarr avec le nom « ${nom} »`);

    try {
      return await this.dolibarrClient.rechercherTiers(nom);
    } catch (error: unknown) {
      this.logger.error(
        `Erreur lors de la recherche de tiers « ${nom} » : ${messageErreur(error)}`,
      );
      return [];
    }
  }

  /**
   * Récupère un tiers par son identifiant Dolibarr
   */
  async getTiers(id: string): Promise<TiersDolibarr> {
    this.logger.log(`Récupération du tiers id=${id}`);
    return this.dolibarrClient.getTiers(id);
  }

  /**
   * Crée un nouveau tiers dans Dolibarr
   */
  async creerTiers(data: CreateTiersDto): Promise<string> {
    this.logger.log(`Création d'un tiers « ${data.name} » dans Dolibarr`);

    try {
      const id = await this.dolibarrClient.creerTiers(data);
      this.logger.log(`Tiers « ${data.name} » créé avec succès — id=${id}`);
      return id;
    } catch (error: unknown) {
      this.logger.error(
        `Échec de la création du tiers « ${data.name} » : ${messageErreur(error)}`,
      );
      throw error;
    }
  }

  /**
   * Met à jour un tiers existant dans Dolibarr
   */
  async modifierTiers(
    id: string,
    data: Partial<CreateTiersDto>,
  ): Promise<string> {
    this.logger.log(`Mise à jour du tiers Dolibarr id=${id}`);
    try {
      return await this.dolibarrClient.modifierTiers(id, data);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Échec de la mise à jour du tiers id=${id} : ${message}`);
      throw error;
    }
  }

  /**
   * Retire un tiers de Dolibarr : suppression si Dolibarr l'accepte, sinon
   * (tiers déjà lié à des factures, commandes…) passage au statut « clos »
   * pour conserver l'historique comptable.
   */
  async supprimerOuCloreTiers(id: string): Promise<'SUPPRIME' | 'CLOS'> {
    try {
      await this.dolibarrClient.supprimerTiers(id);
      return 'SUPPRIME';
    } catch (erreurSuppression: unknown) {
      this.logger.warn(
        `Suppression du tiers Dolibarr id=${id} refusée (${messageErreur(erreurSuppression)}) : passage au statut clos.`,
      );
      // status 0 = tiers clos dans Dolibarr.
      await this.dolibarrClient.modifierTiers(id, { status: 0 });
      return 'CLOS';
    }
  }

  /** Champs métier à mettre à jour sur un tiers déjà présent dans Dolibarr. */
  private extraireChampsMiseAJour(
    details?: Partial<CreateTiersDto>,
  ): Partial<CreateTiersDto> {
    if (!details) return {};

    const champs: Partial<CreateTiersDto> = {};
    const cles = [
      'address', 'zip', 'town', 'phone', 'email', 'forme_juridique',
      'activite', 'responsable_nom', 'array_options', 'note_public',
    ] as const;

    for (const cle of cles) {
      const valeur = details[cle];
      if (valeur !== undefined && valeur !== '') {
        Object.assign(champs, { [cle]: valeur });
      }
    }
    return champs;
  }

  /**
   * Synchronise un tiers avec Dolibarr :
   * 1. Recherche par nom exact
   * 2. Si trouvé → retourne l'id existant
   * 3. Sinon → crée le tiers et retourne le nouvel id
   *
   * @param nom - Raison sociale du tiers
   * @param typeClient - Type : 'client', 'fournisseur', 'prospect', 'entreprise', 'bailleur', 'client_fournisseur'
   * @param details - Coordonnées et informations complémentaires (adresse, email, téléphone, etc.)
   * @returns L'identifiant du tiers Dolibarr (id_tiers)
   */
  async synchroniserTiers(
    nom: string,
    typeClient: string,
    details?: Partial<CreateTiersDto>,
  ): Promise<string> {
    this.logger.log(
      `Synchronisation du tiers « ${nom} » (type=${typeClient})`,
    );

    try {
      // Étape 1 : Rechercher un tiers existant avec le même nom
      const tiersExistants = await this.dolibarrClient.rechercherTiers(nom);

      // Chercher un match exact (insensible à la casse)
      const tiersExact = tiersExistants.find(
        (t) => t.name?.toLowerCase().trim() === nom.toLowerCase().trim(),
      );

      if (tiersExact) {
        this.logger.log(
          `Tiers « ${nom} » déjà existant dans Dolibarr — id=${tiersExact.id}`,
        );
        const champsMiseAJour = this.extraireChampsMiseAJour(details);
        if (Object.keys(champsMiseAJour).length > 0) {
          await this.modifierTiers(tiersExact.id, champsMiseAJour);
        }
        return tiersExact.id;
      }

      // Étape 2 : Mapper le type client vers les champs Dolibarr
      const typeMapping = TYPE_CLIENT_MAP[typeClient.toLowerCase()] || {
        client: 1,
        fournisseur: 0,
      };

      if (!TYPE_CLIENT_MAP[typeClient.toLowerCase()]) {
        this.logger.warn(
          `Type client « ${typeClient} » non reconnu — utilisation du mapping par défaut (client=1, fournisseur=0)`,
        );
      }

      // Étape 3 : Construire les données du tiers
      const tiersData: CreateTiersDto = {
        name: nom.trim(),
        client: typeMapping.client,
        fournisseur: typeMapping.fournisseur,
        // Code pays Madagascar par défaut
        country_id: details?.country_id ?? 134,
        ...details,
        // Écraser name au cas où details le contiendrait
        ...(details?.name ? {} : { name: nom.trim() }),
      };

      // Étape 4 : Créer le tiers dans Dolibarr
      const idTiers = await this.dolibarrClient.creerTiers(tiersData);

      this.logger.log(
        `Tiers « ${nom} » synchronisé avec succès — id_tiers=${idTiers}`,
      );

      return idTiers;
    } catch (error: unknown) {
      const message = messageErreur(error);
      this.logger.error(
        `Échec de la synchronisation du tiers « ${nom} » : ${message}`,
      );

      // Ne pas crasher l'application — propager l'erreur de manière contrôlée
      throw new Error(
        `Impossible de synchroniser le tiers « ${nom} » avec Dolibarr : ${message}`,
      );
    }
  }

  /**
   * Mappe une entreprise PHAOS vers le module Tiers Dolibarr (`/thirdparties`).
   *
   * Correspondance des champs :
   * - `nom` → `name`
   * - `forme juridique` → `forme_juridique` + `array_options.options_forme_juridique`
   * - `siege social` → `address`
   * - `contact responsable` → `phone`
   * - `email` → `email`
   * - `activite` → `array_options.options_activite`
   */
  async synchroniserEntreprise(dto: SynchroniserEntrepriseDto): Promise<string> {
    const arrayOptions: Record<string, string | number> = {};
    if (dto.formeJuridique) {
      arrayOptions.options_forme_juridique = dto.formeJuridique;
    }
    if (dto.activite) {
      arrayOptions.options_activite = dto.activite;
    }
    if (dto.responsableNom) {
      arrayOptions.options_responsable_nom = dto.responsableNom;
    }

    const details: Partial<CreateTiersDto> = {
      address: dto.siegeSocial,
      zip: dto.codePostal,
      town: dto.ville,
      phone: dto.contactResponsable,
      email: dto.email,
      forme_juridique: dto.formeJuridique,
      activite: dto.activite,
      responsable_nom: dto.responsableNom,
      note_public: dto.responsableNom
        ? `Responsable entreprise : ${dto.responsableNom}`
        : undefined,
      ...(Object.keys(arrayOptions).length > 0 ? { array_options: arrayOptions } : {}),
    };

    return this.synchroniserTiers(
      dto.nom,
      dto.typeClient ?? 'entreprise',
      details,
    );
  }

  /**
   * Récupère ou crée le tiers Dolibarr d'un ministère/bailleur, puis conserve
   * la liaison avec le projet et la distribution dans les champs personnalisés.
   *
   * La méthode privilégie :
   * 1. l'identifiant Dolibarr fourni ;
   * 2. un tiers existant portant exactement le même nom ;
   * 3. la création d'un nouveau tiers.
   */
  async recupererOuLierTiersProjet(
    dto: LienTiersProjetDto,
  ): Promise<TiersDolibarr> {
    const nom = dto.nom.trim();
    if (!nom) {
      throw new Error(
        'Le nom du ministère ou du bailleur est obligatoire pour la liaison Dolibarr.',
      );
    }

    const options: Record<string, string | number> = {
      options_phaos_entite: dto.typeTiers,
    };
    const projetIds =
      dto.projetIds && dto.projetIds.length > 0
        ? dto.projetIds
        : dto.projetId
          ? [dto.projetId]
          : [];
    if (dto.identifiantPhaos) {
      options.options_phaos_entite_id = dto.identifiantPhaos;
    }
    if (projetIds.length > 0) {
      options.options_phaos_projet_id = projetIds.join(',');
    }
    if (dto.regions && dto.regions.length > 0) {
      options.options_phaos_regions = dto.regions.join(', ');
    }
    if (dto.distributionId) {
      options.options_phaos_distribution_id = dto.distributionId;
    }

    const notePublique = [
      `PHAOS — ${dto.typeTiers === 'ministere' ? 'Ministère' : 'Bailleur'} : ${nom}`,
      dto.titreProjet
        ? `Projet : ${dto.titreProjet}`
        : projetIds.length > 0
          ? `Projet(s) : ${projetIds.join(', ')}`
          : '',
      dto.regions && dto.regions.length > 0
        ? `Régions : ${dto.regions.join(', ')}`
        : '',
      dto.distributionId ? `Distribution : ${dto.distributionId}` : '',
    ]
      .filter(Boolean)
      .join(' — ');

    let tiers: TiersDolibarr | undefined;

    if (dto.identifiantDolibarr) {
      try {
        tiers = await this.getTiers(dto.identifiantDolibarr);
      } catch (error: unknown) {
        this.logger.warn(
          `Tiers Dolibarr id=${dto.identifiantDolibarr} introuvable (${messageErreur(error)}) — recherche par nom.`,
        );
      }
    }

    if (!tiers) {
      const tiersExistants = await this.rechercherTiers(nom);
      tiers = tiersExistants.find(
        (candidat) =>
          candidat.name?.toLowerCase().trim() === nom.toLowerCase(),
      );
    }

    if (tiers) {
      await this.modifierTiers(tiers.id, {
        array_options: options,
        note_public: notePublique,
      });
      this.logger.log(
        `Tiers ${dto.typeTiers} « ${nom} » lié au(x) projet(s) ${projetIds.join(', ') || '—'} (id=${tiers.id})`,
      );
      return tiers;
    }

    const idTiers = await this.synchroniserTiers(nom, dto.typeTiers, {
      array_options: options,
      note_public: notePublique,
    });
    this.logger.log(
      `Tiers ${dto.typeTiers} « ${nom} » créé et lié au(x) projet(s) ${projetIds.join(', ') || '—'} (id=${idTiers})`,
    );
    return this.getTiers(idTiers);
  }
}
