import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  BadRequestException,
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, In, IsNull, Repository } from 'typeorm';
import {
  AspectsTechniquesProduit,
  Produit,
  StatutConformite,
  StatutStock,
} from './entities/produit.entity';
import { LotProduit } from './entities/lot-produit.entity';
import {
  LotImport,
  StatutLotImport,
} from '../imports/entities/lot-import.entity';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import { QrCodeGeneratorService } from '../qr/qr-code-generator.service';
import { QrStorageService } from '../qr/qr-storage/qr-storage.service';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { Vente } from '../ventes/entities/vente.entity';
import { VenteProduit } from '../ventes/entities/vente-produit.entity';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';
import { Remplacement } from '../sav/entities/remplacement.entity';
import {
  reinitialiserMenagesLies,
  releverMenagesLiesAuxProduits,
} from '../beneficiaires/reinitialisation-menages';
import {
  CategorieSuiviUsage,
  SuiviUsageSAV,
} from '../sav/entities/suivi-usage-sav.entity';
import { Garantie } from '../garanties/entities/garantie.entity';
import { Alerte } from '../alertes/entities/alerte.entity';
import { RoleName } from '../../common/enums';
import { ENTREPOT_DEFAUT_ID, Entrepot } from '../entrepots/entities/entrepot.entity';
import {
  DolibarrApiClient,
  FicheProduitDolibarr,
} from '../dolibarr/infrastructure/dolibarr-api.client';
import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import { createHmac, randomUUID } from 'crypto';
import { calculerSignatureCaracteristiques } from './lot-signature';
import { CartographieQueryDto } from './dto/cartographie-query.dto';
import { User } from '../identity/users/entities/user.entity';
import { verifierAccesProduit } from './product-access';
import { executerAvecConcurrence } from '../dolibarr/infrastructure/concurrence-dolibarr';

const DOLIBARR_CACHE_TTL_MS = 5 * 60 * 1000;

export interface FicheProduitCommerciale {
  libelle: string | null;
  description: string | null;
  prix_reference: number | null;
  reference: string | null;
}

export interface SituationProduit {
  possesseur: { nom: string; type: string } | null;
  dernier_mouvement: {
    type: string;
    date: Date;
    responsable: string | null;
    fonction_responsable: string;
  } | null;
  garantie: {
    statut: string;
    pourcentage_restant: number;
    date_activation: Date;
    date_expiration: Date;
  } | null;
  incident: { detail: string | null; date: Date; menage: string } | null;
}

interface EntreeCacheDolibarr {
  expireA: number;
  fiche: FicheProduitDolibarr;
}

export type NaturePointTrajet = 'entrepot' | 'distribution';

export interface PointTrajetProduit {
  id: string;
  produitId: string;
  horodatage: Date;
  nature: NaturePointTrajet;
  evenement: string;
  latitude: number;
  longitude: number;
  lieu: string | null;
  responsable: string | null;
  statut: string | null;
  scoreRisque: string | null;
  indicateursTerritoriaux: {
    passagesLieu: number;
    anomaliesLieu: number;
    totalPassages: number;
  };
}

/** Caractéristiques techniques et de conformité d'un lot de produits. */
export interface CaracteristiquesLotProduit {
  modele: string | null;
  categorie: string | null;
  combustible: string | null;
  materiau: string | null;
  prix_indicatif: number | null;
  masse: number | null;
  rendement: number | null;
  economie_combustible: number | null;
  chambre_combustion: string | null;
  epaisseur_insert: number | null;
  epaisseur_coque: number | null;
  hauteur_pose_marmite: number | null;
  dimensions: string | null;
  duree_vie: string | null;
  norme_reference: string;
  resultat_essai: string;
  statut_conformite: string | null;
  unites: number;
}

/** Lot proposé dans la liste déroulante du formulaire entreprise. */
export interface LotProduitOption {
  id: string;
  code_lot: string;
  signature_caracteristiques: string | null;
  id_entreprise_ref: string | null;
  entreprise_id: string | null;
  deja_rattache: boolean;
  nombre_produits: number;
  unites: number;
  reference_lot_groupee: string | null;
  reference_unique: string | null;
  references_produits: string[];
  caracteristiques: CaracteristiquesLotProduit;
}

/** Fiche technique d'un lot de foyers (une fiche par lot enregistré en base). */
export interface FicheTechniqueFoyer extends LotProduitOption {
  entreprise_nom: string | null;
  /** Nombre d'unités par statut de stock (clé = valeur brute du statut). */
  stock: Record<string, number>;
  date_creation: Date;
}

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  constructor(
    @InjectRepository(Produit)
    private readonly produitsRepository: Repository<Produit>,
    @InjectRepository(LotProduit)
    private readonly lotsProduitRepository: Repository<LotProduit>,
    private readonly dolibarrApiClient: DolibarrApiClient,
    private readonly qrCodeGeneratorService: QrCodeGeneratorService,
    private readonly qrStorageService: QrStorageService,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    private readonly dolibarrService?: DolibarrService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
  ) {}

  private readonly cacheDolibarr = new Map<string, EntreeCacheDolibarr>();
  private readonly requetesDolibarrEnCours = new Map<
    string,
    Promise<FicheProduitDolibarr>
  >();

  /**
   * Liste les lots de produits proposés dans la liste déroulante du formulaire
   * de création / modification d'entreprise.
   *
   * - Superadmin sans `entrepriseId` : uniquement les lots non rattachés.
   * - Superadmin avec `entrepriseId` : les lots de l'entreprise + les lots non
   *   rattachés, afin de pouvoir compléter un rattachement existant.
   * - Utilisateur entreprise : uniquement les lots de sa propre entreprise.
   *
   * Les références unique (`CODE_ENTREPRISE-id_produit`) et de lot groupé
   * (`code_lot-numéro_série`) sont calculées à la volée : aucune colonne
   * supplémentaire n'est nécessaire.
   */
  async listerLotsProduit(
    entrepriseId: string | undefined,
    user: User,
  ): Promise<LotProduitOption[]> {
    const role: string | undefined =
      typeof user.role === 'string' ? user.role : user.role?.name;
    const estSuperAdmin = role === RoleName.SUPERADMIN;

    let filtreEntreprise = entrepriseId?.trim() || undefined;
    if (!estSuperAdmin) {
      const organisationId =
        user.organizationId ||
        (user as User & { entrepriseId?: string }).entrepriseId;
      if (!organisationId) {
        throw new ForbiddenException(
          'Accès refusé : aucun rattachement entreprise pour cet utilisateur.',
        );
      }
      filtreEntreprise = organisationId;
    }

    const where = !estSuperAdmin
      ? { id_entreprise_ref: filtreEntreprise }
      : filtreEntreprise
        ? [
            { id_entreprise_ref: filtreEntreprise },
            { id_entreprise_ref: IsNull() },
          ]
        : { id_entreprise_ref: IsNull() };

    const lots = await this.lotsProduitRepository.find({
      where,
      relations: { produits: true },
      order: { code_lot: 'ASC' },
    });

    return lots
      .filter((lot) => (lot.produits?.length ?? 0) > 0)
      .map((lot) => this.construireOptionLot(lot))
      .sort((a, b) => a.code_lot.localeCompare(b.code_lot));
  }

  /**
   * Fiches techniques des foyers enregistrés en base : une fiche par lot, avec
   * les caractéristiques du produit, l'entreprise rattachée et la répartition
   * du stock. Le superadmin voit tous les lots, une entreprise uniquement les
   * siens.
   */
  async listerFichesTechniques(user: User): Promise<FicheTechniqueFoyer[]> {
    const role: string | undefined =
      typeof user.role === 'string' ? user.role : user.role?.name;
    const estSuperAdmin = role === RoleName.SUPERADMIN;
    const organisationId =
      user.organizationId ||
      (user as User & { entrepriseId?: string }).entrepriseId;
    if (!estSuperAdmin && !organisationId) {
      throw new ForbiddenException(
        'Accès refusé : aucun rattachement entreprise pour cet utilisateur.',
      );
    }

    const lots = await this.lotsProduitRepository.find({
      where: estSuperAdmin ? {} : { id_entreprise_ref: organisationId },
      relations: { produits: true },
      order: { date_creation: 'DESC' },
    });
    const lotsAvecProduits = lots.filter((lot) => (lot.produits?.length ?? 0) > 0);

    const entrepriseIds = Array.from(
      new Set(
        lotsAvecProduits
          .map((lot) => lot.id_entreprise_ref)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const noms = new Map<string, string>();
    if (entrepriseIds.length > 0) {
      const lignes: Array<{ id: string; name: string }> =
        await this.produitsRepository.manager.query(
          'SELECT id, name FROM organizations WHERE id = ANY($1::uuid[])',
          [entrepriseIds],
        );
      for (const ligne of lignes) noms.set(ligne.id, ligne.name);
    }

    return lotsAvecProduits.map((lot) => {
      const stock: Record<string, number> = {};
      for (const produit of lot.produits ?? []) {
        const cle = String(produit.statut_stock);
        stock[cle] =
          (stock[cle] ?? 0) +
          (Number.isFinite(produit.unites) ? produit.unites : 1);
      }
      return {
        ...this.construireOptionLot(lot),
        entreprise_nom: lot.id_entreprise_ref
          ? (noms.get(lot.id_entreprise_ref) ?? null)
          : null,
        stock,
        date_creation: lot.date_creation,
      };
    });
  }

  /** Assemble l'option de lot (caractéristiques, unités et références). */
  private construireOptionLot(lot: LotProduit): LotProduitOption {
    const produits = [...(lot.produits ?? [])].sort((a, b) =>
      a.numero_serie.localeCompare(b.numero_serie),
    );
    const representant = produits[0];
    const unites = produits.reduce(
      (total, produit) =>
        total + (Number.isFinite(produit.unites) ? produit.unites : 1),
      0,
    );

    const codeEntreprise = representant?.entreprise?.trim() || 'PHAOS';
    const identifiantProduit =
      representant?.id_produit?.trim() || representant?.numero_serie;
    const referenceUnique = representant
      ? `${codeEntreprise}-${identifiantProduit}`
      : null;
    const referencesProduits = produits.map(
      (produit) => `${lot.code_lot}-${produit.numero_serie}`,
    );

    const caracteristiques: CaracteristiquesLotProduit = {
      modele: representant?.modele ?? null,
      categorie: representant?.categorie ?? null,
      combustible: representant?.combustible ?? null,
      materiau: representant?.materiau ?? null,
      prix_indicatif: representant?.prix_indicatif ?? null,
      masse: representant?.masse ?? null,
      rendement: representant?.rendement ?? null,
      economie_combustible: representant?.economie_combustible ?? null,
      chambre_combustion: representant?.chambre_combustion ?? null,
      epaisseur_insert: representant?.epaisseur_insert ?? null,
      epaisseur_coque: representant?.epaisseur_coque ?? null,
      hauteur_pose_marmite: representant?.hauteur_pose_marmite ?? null,
      dimensions: representant?.dimensions ?? null,
      duree_vie: representant?.duree_vie ?? null,
      norme_reference: this.determinerNormeReference(representant?.combustible),
      resultat_essai: this.determinerResultatEssai(
        representant?.statut_conformite,
        representant?.motifs_non_conformite,
      ),
      statut_conformite: representant?.statut_conformite ?? null,
      unites,
    };

    return {
      id: lot.id,
      code_lot: lot.code_lot,
      signature_caracteristiques: lot.signature_caracteristiques ?? null,
      id_entreprise_ref: lot.id_entreprise_ref ?? null,
      entreprise_id: lot.id_entreprise_ref ?? null,
      deja_rattache: Boolean(lot.id_entreprise_ref),
      nombre_produits: produits.length,
      unites,
      reference_lot_groupee: representant
        ? `${lot.code_lot}-${representant.numero_serie}`
        : lot.code_lot,
      reference_unique: referenceUnique,
      references_produits: referencesProduits,
      caracteristiques,
    };
  }

  /**
   * Norme de référence applicable au produit selon son combustible :
   * NMG 106-3/2025 pour le bois de feu, NMG 106-1/2025 pour le charbon de bois
   * et le biocharbon.
   */
  private determinerNormeReference(
    combustible: string | null | undefined,
  ): string {
    const valeur = (combustible ?? '').toLowerCase();
    const estBoisDeFeu =
      valeur.includes('bois de feu') ||
      (valeur.includes('bois') && !valeur.includes('charbon'));
    return estBoisDeFeu ? 'NMG 106-3/2025' : 'NMG 106-1/2025';
  }

  /** Synthétise le résultat d'essai à partir du statut de conformité. */
  private determinerResultatEssai(
    statut: StatutConformite | null | undefined,
    motifs: string[] | null | undefined,
  ): string {
    switch (statut) {
      case StatutConformite.CONFORME:
      case StatutConformite.VALIDE:
        return 'Satisfaisant';
      case StatutConformite.NON_CONFORME:
      case StatutConformite.NON_CONFORME_MINEUR:
      case StatutConformite.NON_CONFORME_MAJEUR:
        return motifs && motifs.length > 0
          ? `Non satisfaisant — ${motifs.join(', ')}`
          : 'Non satisfaisant';
      case StatutConformite.EN_ATTENTE:
        return 'En attente d’essai';
      default:
        return 'Non renseigné';
    }
  }

  async rechercher(
    query: string,
    user: User,
    numeroSerieUniquement = false,
    disponibleUniquement = false,
  ): Promise<Produit[]> {
    const valeur = query?.trim();
    if (!valeur) return [];
    const valeurEstUuid = isUUID(valeur, 'all');

    // Les QR actuels encodent l’URL de la fiche avec le numéro de série en dernier segment.
    let identifiant = valeur;
    try {
      const url = new URL(valeur);
      const segments = url.pathname.split('/').filter(Boolean);
      const dernierSegment = segments[segments.length - 1];
      if (dernierSegment) identifiant = decodeURIComponent(dernierSegment);
    } catch {
      // Une saisie qui n’est pas une URL est recherchée telle quelle.
    }

    const qb = this.produitsRepository
      .createQueryBuilder('produit')
      .leftJoinAndSelect('produit.codeQr', 'codeQr')
      .where(
        new Brackets((conditions) => {
          conditions.where('produit.numero_serie ILIKE :partiel', {
            partiel: `%${identifiant}%`,
          });
          if (numeroSerieUniquement) return;

          conditions
            .orWhere('produit.id_produit ILIKE :partiel', {
              partiel: `%${identifiant}%`,
            })
            .orWhere('produit.reference_lot ILIKE :partiel', {
              partiel: `%${identifiant}%`,
            })
            .orWhere('produit.modele ILIKE :partiel', {
              partiel: `%${identifiant}%`,
            })
            .orWhere('codeQr.code = :code', { code: valeur });
          if (valeurEstUuid) {
            conditions.orWhere('codeQr.id = :id', { id: valeur });
          }
        }),
      );

    if (disponibleUniquement) {
      qb.andWhere('produit.statut_stock = :statutStockDisponible', {
        statutStockDisponible: StatutStock.EN_STOCK,
      })
        .andWhere('produit.statut_conformite IN (:...statutsConformesDisponibles)', {
          statutsConformesDisponibles: [
            StatutConformite.CONFORME,
            StatutConformite.VALIDE,
          ],
        })
        .andWhere('codeQr.statut = :statutQrDisponible', {
          statutQrDisponible: StatutCodeQr.ACTIVE,
        })
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM vente_produits venteProduit WHERE venteProduit.produit_id = produit.id)',
        )
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM distributions distribution WHERE distribution.produit_id = produit.id)',
        );
    }

    const role: string | undefined =
      typeof user.role === 'string' ? user.role : user.role?.name;
    // L'agent terrain (même règle que verifierAccesProduit) et le revendeur
    // enregistrent les mouvements des foyers de toutes les entreprises
    // (vente, distribution, suivi SAV) : sans cette exception, le scan d'un QR
    // valide rattaché à une entreprise renvoyait « Produit non trouvé ».
    const rechercheTousProduits =
      role === RoleName.SUPERADMIN ||
      role === RoleName.AGENT_TERRAIN ||
      role === RoleName.REVENDEUR;
    if (!rechercheTousProduits) {
      const entrepriseUtilisateur =
        user.organizationId ||
        (user as User & { entrepriseId?: string }).entrepriseId;
      qb.leftJoin('produit.lotProduit', 'lotProduit').andWhere(
        new Brackets((conditions) => {
          conditions.where('lotProduit.id_entreprise_ref IS NULL');
          if (entrepriseUtilisateur) {
            conditions.orWhere(
              'lotProduit.id_entreprise_ref = :organizationId',
              { organizationId: entrepriseUtilisateur },
            );
          }
        }),
      );
    }

    const produits = await qb
      .orderBy('produit.numero_serie', 'ASC')
      .take(20)
      .getMany();
    if (produits.length) return produits;

    // Distingue un identifiant valide appartenant à une autre structure d'un code inexistant.
    if (role !== RoleName.SUPERADMIN) {
      const requeteCorrespondanceExacte = this.produitsRepository
        .createQueryBuilder('produit')
        .leftJoin('produit.codeQr', 'codeQr')
        .where('produit.numero_serie = :identifiant', { identifiant });
      if (!numeroSerieUniquement) {
        requeteCorrespondanceExacte.orWhere('codeQr.code = :code', {
          code: valeur,
        });
        if (valeurEstUuid) {
          requeteCorrespondanceExacte.orWhere('codeQr.id = :id', {
            id: valeur,
          });
        }
      }
      const correspondanceExacte = await requeteCorrespondanceExacte.getOne();
      if (correspondanceExacte) {
        const lot = await this.produitsRepository.findOne({
          where: { id: correspondanceExacte.id },
          relations: { lotProduit: true },
        });
        verifierAccesProduit(user, lot?.lotProduit?.id_entreprise_ref, {
          autoriserProduitNonRattache: true,
        });
      }
    }
    throw new NotFoundException('Produit non trouvé');
  }

  async trouverParId(id: string, user: User): Promise<Produit> {
    const produit = await this.produitsRepository.findOne({
      where: { id },
      relations: { codeQr: true, lotProduit: true },
    });
    if (!produit) throw new NotFoundException('Produit non trouvé');
    verifierAccesProduit(user, produit.lotProduit?.id_entreprise_ref, {
      autoriserProduitNonRattache: true,
    });
    return produit;
  }

  async obtenirDetails(id: string, user: User) {
    const produit = await this.produitsRepository.findOne({
      where: { id },
      relations: { codeQr: true, lotProduit: true, lotImport: true },
    });
    if (!produit) throw new NotFoundException('Produit non trouvé');
    verifierAccesProduit(user, produit.lotProduit?.id_entreprise_ref, {
      autoriserProduitNonRattache: true,
    });

    const situation = await this.calculerSituationProduit(produit);
    const idDolibarr = produit.id_produit_dolibarr?.trim();
    if (!idDolibarr) {
      return {
        ...this.assemblerDetails(
          produit,
          null,
          'Produit non synchronisé avec Dolibarr.',
        ),
        situation,
      };
    }

    try {
      const fiche = await this.recupererFicheDolibarrAvecCache(idDolibarr);
      return { ...this.assemblerDetails(produit, fiche), situation };
    } catch (error) {
      this.logger.warn(
        `Fiche Dolibarr indisponible pour le produit PHAOS ${produit.id}: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
      );
      return {
        ...this.assemblerDetails(
          produit,
          null,
          'Dolibarr est momentanément indisponible. Les données locales sont affichées.',
        ),
        situation,
      };
    }
  }

  /**
   * Situation actuelle du produit : possesseur, responsable du dernier
   * mouvement, type de mouvement, garantie et incident SAV éventuel.
   */
  private async calculerSituationProduit(
    produit: Produit,
  ): Promise<SituationProduit | null> {
    try {
      const manager = this.produitsRepository.manager;
      const [ventesProduits, distribution, retours, rebuts, garantie, incident] =
        await Promise.all([
          manager.getRepository(VenteProduit).find({
            where: { produit_id: produit.id },
            relations: { vente: { vendeurAgent: { role: true } } },
          }),
          manager
            .getRepository(Distribution)
            .findOne({ where: { produit_id: produit.id } }),
          manager.getRepository(Retour).find({
            where: { produit_id: produit.id },
            relations: { agent: { role: true } },
          }),
          manager.getRepository(Rebut).find({
            where: { produit_id: produit.id },
            relations: { agent: { role: true } },
          }),
          manager
            .getRepository(Garantie)
            .findOne({ where: { produit_id: produit.id } }),
          manager.getRepository(SuiviUsageSAV).findOne({
            where: { produit_id: produit.id, categorie_suivi: CategorieSuiviUsage.INCIDENT },
            order: { date_suivi: 'DESC' },
          }),
        ]);

      const fonction = (u?: User | null): string =>
        u?.role?.name === RoleName.REVENDEUR ? 'Revendeur' : 'Agent terrain';
      const nomUser = (u?: User | null): string | null =>
        u ? `${u.firstName} ${u.lastName}`.trim() || u.username : null;

      interface Mouvement {
        date: Date;
        type: string;
        responsable: string | null;
        fonction: string;
        possesseur: { nom: string; type: string } | null;
      }
      const mouvements: Mouvement[] = [];

      for (const vp of ventesProduits) {
        const v = vp.vente;
        if (!v) continue;
        const versRevendeur = v.type_vente === 'VENTE_REVENDEUR';
        mouvements.push({
          date: v.date_vente,
          type: versRevendeur
            ? 'Vente à revendeur'
            : v.type_vente === 'VENTE_MENAGE_REVENDEUR'
              ? 'Vente finale par revendeur'
              : 'Vente finale',
          responsable: nomUser(v.vendeurAgent),
          fonction: fonction(v.vendeurAgent),
          possesseur: {
            nom: v.nom_acheteur,
            type: versRevendeur ? 'Revendeur' : 'Ménage',
          },
        });
      }
      if (distribution) {
        mouvements.push({
          date: distribution.date_distribution,
          type: 'Distribution',
          responsable: distribution.responsable_distributeur,
          fonction: 'Agent terrain',
          possesseur: { nom: distribution.beneficiaire, type: 'Ménage' },
        });
      }
      for (const r of retours) {
        mouvements.push({
          date: r.date_retour,
          type: 'Retour',
          responsable: nomUser(r.agent),
          fonction: fonction(r.agent),
          possesseur: null,
        });
      }
      for (const r of rebuts) {
        mouvements.push({
          date: r.date_rebut,
          type: 'Rebut',
          responsable: nomUser(r.agent),
          fonction: fonction(r.agent),
          possesseur: null,
        });
      }
      // Remplacements SAV : retrait (ancien produit) ou remise (produit neuf).
      const remplacements = await manager.query<
        Array<{
          date: Date;
          ancien: boolean;
          agent: string | null;
          beneficiaire: string | null;
          type_beneficiaire: string;
        }>
      >(
        `SELECT r.date_remplacement AS date,
                (r.ancien_produit_id = $1) AS ancien,
                NULLIF(TRIM(CONCAT_WS(' ', a."firstName", a."lastName")), '') AS agent,
                COALESCE(
                  NULLIF(TRIM(COALESCE(b.anarana_sy_fanampiny_loham_pianakaviana, b.nom_chef_menage, b.nom)), ''),
                  NULLIF(TRIM(v.nom_acheteur), '')
                ) AS beneficiaire,
                CASE WHEN r.vente_id IS NOT NULL THEN 'Acheteur' ELSE 'Ménage' END AS type_beneficiaire
           FROM remplacements r
           LEFT JOIN users a ON a.id = r.agent_id
           LEFT JOIN beneficiaires b ON b.id = r.menage_id
           LEFT JOIN ventes v ON v.id = r.vente_id
          WHERE r.ancien_produit_id = $1 OR r.nouveau_produit_id = $1`,
        [produit.id],
      );
      for (const r of remplacements) {
        mouvements.push({
          date: r.date,
          type: r.ancien ? 'Remplacé' : 'Remplacement',
          responsable: r.agent,
          fonction: 'Agent terrain',
          possesseur:
            !r.ancien && r.beneficiaire
              ? { nom: r.beneficiaire, type: r.type_beneficiaire }
              : null,
        });
      }

      mouvements.sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      );
      const dernier = mouvements[0] ?? null;

      return {
        possesseur: dernier?.possesseur ?? null,
        dernier_mouvement: dernier
          ? {
              type: dernier.type,
              date: dernier.date,
              responsable: dernier.responsable,
              fonction_responsable: dernier.fonction,
            }
          : null,
        // Après un rebut ou un retour, plus de suivi de garantie (jusqu'à une
        // nouvelle distribution ou vente).
        garantie:
          garantie &&
          dernier?.type !== 'Rebut' &&
          dernier?.type !== 'Retour' &&
          dernier?.type !== 'Remplacé'
          ? {
              statut: garantie.statut,
              pourcentage_restant: garantie.calculerPourcentage(),
              date_activation: garantie.date_activation,
              date_expiration: garantie.date_expiration,
            }
          : null,
        incident: incident
          ? {
              detail: incident.detail_incident ?? null,
              date: incident.date_suivi,
              menage: incident.nom_menage,
            }
          : null,
      };
    } catch (error) {
      this.logger.warn(
        `Situation produit indisponible pour ${produit.id}: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
      );
      return null;
    }
  }

  async obtenirTrajet(
    produitId: string,
    filtres: CartographieQueryDto,
    user: User,
  ) {
    const produit = await this.produitsRepository.findOne({
      where: { id: produitId },
      relations: { lotProduit: true },
    });
    if (!produit) throw new NotFoundException('Produit non trouvé');
    verifierAccesProduit(user, produit.lotProduit?.id_entreprise_ref, {
      autoriserProduitNonRattache: true,
    });

    const dateDebut = filtres.dateDebut ? new Date(filtres.dateDebut) : null;
    const dateFin = filtres.dateFin ? new Date(filtres.dateFin) : null;
    const dateFinExclusive =
      dateFin && /^\d{4}-\d{2}-\d{2}$/.test(filtres.dateFin!)
        ? new Date(dateFin.getTime() + 24 * 60 * 60 * 1000)
        : null;
    if (dateDebut && dateFin && dateDebut > (dateFinExclusive || dateFin)) {
      throw new BadRequestException(
        'dateDebut doit précéder ou égaler dateFin.',
      );
    }

    const modeleFiltre = filtres.modele?.trim().toLocaleLowerCase();
    const produitCorrespond =
      (!filtres.entrepriseId ||
        produit.lotProduit?.id_entreprise_ref === filtres.entrepriseId) &&
      (!filtres.statut || produit.statut_stock === filtres.statut) &&
      (!modeleFiltre || produit.modele.toLocaleLowerCase() === modeleFiltre);

    if (!produitCorrespond) {
      return {
        produitId: produit.id,
        numeroSerie: produit.numero_serie,
        points: [],
        agregats: this.calculerAgregats([]),
        filtres,
      };
    }

    const points: PointTrajetProduit[] = [];
    const agregats = this.calculerAgregats(points);
    for (const point of points) {
      const territoire = agregats.parTerritoire.find(
        (item) => item.lieu === (point.lieu || 'Lieu non précisé'),
      );
      point.indicateursTerritoriaux = {
        passagesLieu: territoire?.passages ?? 0,
        anomaliesLieu: territoire?.anomalies ?? 0,
        totalPassages: agregats.nombrePoints,
      };
    }

    return {
      produitId: produit.id,
      numeroSerie: produit.numero_serie,
      points,
      agregats,
      filtres,
    };
  }

  private coordonneesValides(
    latitude: number | null | undefined,
    longitude: number | null | undefined,
  ): latitude is number {
    return (
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    );
  }

  private calculerAgregats(points: PointTrajetProduit[]) {
    const parTerritoire = new Map<
      string,
      { passages: number; anomalies: number; dernierPassage: Date }
    >();
    let distanceKm = 0;
    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      const lieu = point.lieu || 'Lieu non précisé';
      const territoire = parTerritoire.get(lieu) ?? {
        passages: 0,
        anomalies: 0,
        dernierPassage: point.horodatage,
      };
      territoire.passages += 1;
      if (
        point.statut === 'anomalie' ||
        point.scoreRisque === 'orange' ||
        point.scoreRisque === 'rouge'
      ) {
        territoire.anomalies += 1;
      }
      if (point.horodatage > territoire.dernierPassage)
        territoire.dernierPassage = point.horodatage;
      parTerritoire.set(lieu, territoire);

      if (index > 0) distanceKm += this.distanceKm(points[index - 1], point);
    }

    return {
      nombrePoints: points.length,
      nombreEntrepots: points.filter((point) => point.nature === 'entrepot')
        .length,
      nombreAnomalies: points.filter(
        (point) =>
          point.statut === 'anomalie' ||
          point.scoreRisque === 'orange' ||
          point.scoreRisque === 'rouge',
      ).length,
      distanceKm: Math.round(distanceKm * 100) / 100,
      premierPassage: points[0]?.horodatage ?? null,
      dernierPassage: points[points.length - 1]?.horodatage ?? null,
      parTerritoire: Array.from(parTerritoire, ([lieu, valeur]) => ({
        lieu,
        ...valeur,
      })),
    };
  }

  private distanceKm(a: PointTrajetProduit, b: PointTrajetProduit): number {
    const radians = (degres: number) => (degres * Math.PI) / 180;
    const deltaLat = radians(b.latitude - a.latitude);
    const deltaLon = radians(b.longitude - a.longitude);
    const lat1 = radians(a.latitude);
    const lat2 = radians(b.latitude);
    const facteur =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(facteur), Math.sqrt(1 - facteur));
  }

  private async recupererFicheDolibarrAvecCache(
    id: string,
  ): Promise<FicheProduitDolibarr> {
    const maintenant = Date.now();
    const entree = this.cacheDolibarr.get(id);
    if (entree && entree.expireA > maintenant) return entree.fiche;
    if (entree) this.cacheDolibarr.delete(id);

    const requeteExistante = this.requetesDolibarrEnCours.get(id);
    if (requeteExistante) return requeteExistante;

    const requete = this.dolibarrApiClient
      .recupererFicheProduit(id)
      .then((fiche) => {
        const maintenant = Date.now();
        for (const [cle, entreeCache] of this.cacheDolibarr) {
          if (entreeCache.expireA <= maintenant) this.cacheDolibarr.delete(cle);
        }
        if (this.cacheDolibarr.size >= 500 && !this.cacheDolibarr.has(id)) {
          const premiereCle = this.cacheDolibarr.keys().next().value;
          if (premiereCle) this.cacheDolibarr.delete(premiereCle);
        }
        this.cacheDolibarr.set(id, {
          fiche,
          expireA: maintenant + DOLIBARR_CACHE_TTL_MS,
        });
        return fiche;
      })
      .finally(() => this.requetesDolibarrEnCours.delete(id));
    this.requetesDolibarrEnCours.set(id, requete);
    return requete;
  }

  private assemblerDetails(
    produit: Produit,
    ficheDolibarr: FicheProduitDolibarr | null,
    messageInformation?: string,
  ) {
    const prix = ficheDolibarr?.price ?? ficheDolibarr?.price_ttc;
    const detailsCommerciaux: FicheProduitCommerciale = {
      libelle: ficheDolibarr?.label || produit.modele || null,
      description: ficheDolibarr?.description || null,
      prix_reference:
        prix === undefined || prix === null || prix === ''
          ? null
          : Number.isFinite(Number(prix))
            ? Number(prix)
            : null,
      reference: ficheDolibarr?.ref || null,
    };

    return {
      ...produit,
      donnees_commerciales: detailsCommerciaux,
      dolibarr_indisponible: !ficheDolibarr,
      source_donnees: ficheDolibarr ? 'dolibarr' : 'local_fallback',
      ...(messageInformation
        ? { message_information: messageInformation }
        : {}),
    };
  }

  /**
   * Tâche 2.5 — Supprime les produits importés et leurs dépendances (QR codes,
   * alertes, distributions, preuves, lots) dans une transaction TypeORM atomique.
   */
  async supprimerProduitsImportes(
    lotImportId?: string,
    brouillonSeulement = false,
  ): Promise<{
    produits_supprimes: number;
    lots_supprimes: number;
    lots_produits_supprimes: number;
    lots_imports_supprimes: number;
  }> {
    const identifiantLotImport = lotImportId?.trim();
    if (!identifiantLotImport) {
      throw new BadRequestException(
        'Sélectionnez un lot d’import précis avant de supprimer des produits.',
      );
    }

    const ds = this.dataSource ?? this.produitsRepository.manager.connection;
    const produitsDolibarr = await ds.transaction(async (manager) => {
      const produitRepo = manager.getRepository(Produit);
      const qrRepo = manager.getRepository(CodeQR);
      const distRepo = manager.getRepository(Distribution);
      const preuveRepo = manager.getRepository(PiecePreuve);
      const alerteRepo = manager.getRepository(AlerteAnomalie);
      const alerteUsageRepo = manager.getRepository(Alerte);
      const venteProduitRepo = manager.getRepository(VenteProduit);
      const venteRepo = manager.getRepository(Vente);
      const retourRepo = manager.getRepository(Retour);
      const rebutRepo = manager.getRepository(Rebut);
      const remplacementRepo = manager.getRepository(Remplacement);
      const suiviUsageRepo = manager.getRepository(SuiviUsageSAV);
      const garantieRepo = manager.getRepository(Garantie);
      const entrepotRepo = manager.getRepository(Entrepot);
      const lotProduitRepo = manager.getRepository(LotProduit);
      const lotImportRepo = manager.getRepository(LotImport);

      let produits: Produit[];
      if (brouillonSeulement) {
        const lotImport = await lotImportRepo.findOne({
          where: { id: identifiantLotImport },
          lock: { mode: 'pessimistic_write' },
        });
        if (!lotImport) {
          throw new NotFoundException(
            `Le lot d’import "${identifiantLotImport}" est introuvable.`,
          );
        }
        if (lotImport.statut !== StatutLotImport.EN_COURS) {
          throw new BadRequestException(
            'Seul un lot d’import encore en brouillon peut être vidé.',
          );
        }

        produits = await produitRepo.find({
          where: {
            lot_import_id: identifiantLotImport,
            statut_stock: StatutStock.EN_ATTENTE,
            code_qr_id: IsNull(),
            id_produit_dolibarr: IsNull(),
          },
        });
        const totalProduitsImport = await produitRepo.count({
          where: { lot_import_id: identifiantLotImport },
        });
        if (produits.length !== totalProduitsImport) {
          throw new BadRequestException(
            'Le lot contient des produits déjà validés ou synchronisés; utilisez la suppression complète du lot.',
          );
        }
      } else {
        produits = await produitRepo.find({
          where: { lot_import_id: identifiantLotImport },
        });
      }
      const produitIds = produits.map((p) => p.id);
      let produitsSupprimes = 0;
      let lotsProduitsSupprimes = 0;
      let lotsImportsSupprimes = 0;
      const lotImportIds = [
        ...new Set(produits.map((p) => p.lot_import_id).filter(Boolean)),
      ] as string[];
      const lotProduitIds = [
        ...new Set(produits.map((p) => p.lot_produit_id).filter(Boolean)),
      ] as string[];

      const produitsDisponiblesParEntrepot = new Map<string, number>();
      for (const produit of produits) {
        if (produit.statut_stock !== StatutStock.EN_STOCK) continue;
        const quantite = produit.unites ?? 1;
        produitsDisponiblesParEntrepot.set(
          produit.entrepot_id,
          (produitsDisponiblesParEntrepot.get(produit.entrepot_id) ?? 0) +
            quantite,
        );
      }

      if (produitIds.length > 0) {
        // Relevé avant suppression : ensuite, les liens ménage → produit/distribution sont perdus.
        const menagesLies = await releverMenagesLiesAuxProduits(
          manager,
          produitIds,
        );

        const lignesVente = await venteProduitRepo.find({
          where: { produit_id: In(produitIds) },
          select: { id: true, vente_id: true },
        });
        const venteIds = [...new Set(lignesVente.map((ligne) => ligne.vente_id))];
        if (lignesVente.length > 0) {
          await venteProduitRepo.delete({
            id: In(lignesVente.map((ligne) => ligne.id)),
          });
        }

        if (venteIds.length > 0) {
          const ventesOrphelines = await venteRepo
            .createQueryBuilder('vente')
            .select('vente.id', 'id')
            .where('vente.id IN (:...venteIds)', { venteIds })
            .andWhere(
              'NOT EXISTS (SELECT 1 FROM vente_produits vp WHERE vp.vente_id = vente.id)',
            )
            .getRawMany<{ id: string }>();
          const venteIdsOrphelines = ventesOrphelines.map((vente) => vente.id);
          if (venteIdsOrphelines.length > 0) {
            await preuveRepo.delete({
              vente_id: In(venteIdsOrphelines),
            });
            await venteRepo.delete({ id: In(venteIdsOrphelines) });
          }
        }

        const dists = await distRepo.find({
          where: { produit_id: In(produitIds) },
        });
        const distIds = dists.map((d) => d.id);
        if (distIds.length > 0) {
          await preuveRepo.delete({ distribution_id: In(distIds) });
          await distRepo.delete({ id: In(distIds) });
        }

        const qrs = await qrRepo.find({
          where: { produit_id: In(produitIds) },
        });
        const qrIds = qrs.map((q) => q.id);

        await produitRepo
          .createQueryBuilder()
          .update(Produit)
          .set({ code_qr_id: () => 'NULL' })
          .where('id IN (:...produitIds)', { produitIds })
          .execute();

        if (qrIds.length > 0) {
          await alerteRepo.delete({ code_qr_id: In(qrIds) });
          await alerteUsageRepo.delete({ code_qr_id: In(qrIds) });
          await qrRepo.delete({ id: In(qrIds) });
        }

        const retours = await retourRepo.find({
          where: { produit_id: In(produitIds) },
          select: { id: true },
        });
        const retourIds = retours.map((retour) => retour.id);
        if (retourIds.length > 0) {
          await preuveRepo.delete({ retour_id: In(retourIds) });
          await retourRepo.delete({ id: In(retourIds) });
        }

        const rebuts = await rebutRepo.find({
          where: { produit_id: In(produitIds) },
          select: { id: true },
        });
        const rebutIds = rebuts.map((rebut) => rebut.id);
        if (rebutIds.length > 0) {
          await preuveRepo.delete({ rebut_id: In(rebutIds) });
          await rebutRepo.delete({ id: In(rebutIds) });
        }

        // Les remplacements SAV référencent l'ancien et le nouveau produit en RESTRICT :
        // sans ce nettoyage, la suppression du produit échoue (erreur 23001).
        await remplacementRepo.delete({ ancien_produit_id: In(produitIds) });
        await remplacementRepo.delete({ nouveau_produit_id: In(produitIds) });
        await suiviUsageRepo.delete({ produit_id: In(produitIds) });
        await garantieRepo.delete({ produit_id: In(produitIds) });
        await alerteUsageRepo.delete({ produit_id: In(produitIds) });
        await alerteRepo.delete({ produit_id: In(produitIds) });

        const resultatSuppression = await produitRepo.delete({
          id: In(produitIds),
        });
        produitsSupprimes = resultatSuppression.affected ?? 0;
        if (produitsSupprimes !== produitIds.length) {
          throw new BadRequestException(
            `Suppression incomplète : ${produitsSupprimes} produit(s) supprimé(s) sur ${produitIds.length}.`,
          );
        }

        // Les ménages servis avec ces produits redeviennent disponibles.
        const menagesReinitialises = await reinitialiserMenagesLies(
          manager,
          menagesLies,
        );
        if (menagesReinitialises > 0) {
          this.logger.log(
            `${menagesReinitialises} ménage(s) remis à leur statut initial après la suppression du lot ${identifiantLotImport}.`,
          );
        }
      }

      const produitsRestantsDansImport = await produitRepo.count({
        where: { lot_import_id: identifiantLotImport },
      });
      if (produitsRestantsDansImport > 0 && !brouillonSeulement) {
        throw new BadRequestException(
          `Suppression incomplète : ${produitsRestantsDansImport} produit(s) restent rattachés au lot d’import.`,
        );
      }

      for (const entrepotId of produitsDisponiblesParEntrepot.keys()) {
        const stockRestant = await produitRepo
          .createQueryBuilder('produit')
          .select('COALESCE(SUM(produit.unites), 0)', 'stock')
          .where('produit.entrepot_id = :entrepotId', { entrepotId })
          .andWhere('produit.statut_stock = :statut', {
            statut: StatutStock.EN_STOCK,
          })
          .getRawOne<{ stock: string | number }>();
        await entrepotRepo.update(
          { id: entrepotId },
          { stock_disponible: Number(stockRestant?.stock ?? 0) },
        );
      }

      for (const lpId of lotProduitIds) {
        const restants = await produitRepo.count({
          where: { lot_produit_id: lpId },
        });
        if (restants === 0) {
          const resultat = await lotProduitRepo.delete({ id: lpId });
          lotsProduitsSupprimes += resultat.affected ?? 0;
        }
      }

      for (const liId of new Set([...lotImportIds, identifiantLotImport])) {
        const restantsProd = await produitRepo.count({
          where: { lot_import_id: liId },
        });
        const restantsMen = await manager
          .getRepository(Beneficiaire)
          .count({ where: { lot_import_id: liId } });
        if (restantsProd === 0 && restantsMen === 0) {
          const resLot = await lotImportRepo.delete({ id: liId });
          lotsImportsSupprimes += resLot.affected ?? 0;
        }
      }

      this.cacheDolibarr.clear();

      return {
        idsDolibarr: produits
          .map((produit) => produit.id_produit_dolibarr?.trim())
          .filter((id): id is string => Boolean(id)),
        resultat: {
          produits_supprimes: produitsSupprimes,
          lots_supprimes: lotsProduitsSupprimes + lotsImportsSupprimes,
          lots_produits_supprimes: lotsProduitsSupprimes,
          lots_imports_supprimes: lotsImportsSupprimes,
        },
      };
    });

    if (produitsDolibarr.idsDolibarr.length > 0 && !this.dolibarrService) {
      this.logger.warn(
        `Suppression locale effectuée, mais ${produitsDolibarr.idsDolibarr.length} fiche(s) Dolibarr n’ont pas été supprimées : service indisponible.`,
      );
    } else if (this.dolibarrService) {
      const dolibarr = this.dolibarrService;
      const supprimerFiche = async (id: string) => {
        try {
          await dolibarr.supprimerFicheProduit(id);
        } catch (error) {
          this.logger.warn(
            `Suppression locale effectuée; suppression Dolibarr ignorée pour le produit ${id}: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        }
      };
      await executerAvecConcurrence(
        produitsDolibarr.idsDolibarr,
        supprimerFiche,
      );
    }

    // Produits supprimés : leurs anomalies « données manquantes » sont résolues.
    this.eventEmitter?.emit('imports.supprimes', { categorie: 'PRODUITS' });
    return produitsDolibarr.resultat;
  }

  /** Liste les produits enregistrés (filtrés par entreprise si non SuperAdmin). */
  async listerTous(
    user: User,
    disponibleUniquement = false,
  ): Promise<Produit[]> {
    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    const qb = this.produitsRepository
      .createQueryBuilder('produit')
      .innerJoinAndSelect('produit.codeQr', 'codeQr')
      .innerJoinAndSelect('produit.lotProduit', 'lotProduit')
      .innerJoinAndSelect('produit.lotImport', 'lotImport')
      .orderBy('produit.date_creation', 'DESC')
      .take(500);

    if (String(role) !== RoleName.SUPERADMIN) {
      const entrepriseId =
        user.organizationId ||
        (user as User & { entrepriseId?: string }).entrepriseId;
      if (!entrepriseId) return [];
      qb.andWhere('lotProduit.id_entreprise_ref = :entrepriseId', {
        entrepriseId,
      });
    }

    if (disponibleUniquement) {
      qb.andWhere('produit.statut_stock = :statutStockDisponible', {
        statutStockDisponible: StatutStock.EN_STOCK,
      })
        .andWhere('produit.statut_conformite IN (:...statutsConformesDisponibles)', {
          statutsConformesDisponibles: [
            StatutConformite.CONFORME,
            StatutConformite.VALIDE,
          ],
        })
        .andWhere('produit.unites > 0')
        .andWhere('codeQr.statut = :statutQrDisponible', {
          statutQrDisponible: StatutCodeQr.ACTIVE,
        })
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM vente_produits venteProduit WHERE venteProduit.produit_id = produit.id)',
        )
        .andWhere(
          'NOT EXISTS (SELECT 1 FROM distributions distribution WHERE distribution.produit_id = produit.id)',
        );
    }

    return qb.getMany();
  }

  /** Liste les lots de produits disponibles (pour rattachement entreprise/responsable). */
  async listerLots(user: User) {
    const ds = this.dataSource ?? this.produitsRepository.manager.connection;
    const role = typeof user.role === 'string' ? user.role : user.role?.name;
    const qb = ds
      .getRepository(LotProduit)
      .createQueryBuilder('lot')
      .leftJoinAndSelect('lot.produits', 'produit')
      .orderBy('lot.date_creation', 'DESC');

    if (String(role) !== RoleName.SUPERADMIN) {
      const entrepriseId =
        user.organizationId ||
        (user as User & { entrepriseId?: string }).entrepriseId;
      if (!entrepriseId) return [];
      qb.where('lot.id_entreprise_ref = :entrepriseId', { entrepriseId });
    }

    const lots = await qb.getMany();
    return lots.map((lot) => ({
      id: lot.id,
      code_lot: lot.code_lot,
      id_entreprise_ref: lot.id_entreprise_ref ?? null,
      nombre_produits: lot.produits?.length ?? 0,
      total_unites: (lot.produits ?? []).reduce(
        (acc, p) => acc + (p.unites ?? 1),
        0,
      ),
      date_creation: lot.date_creation,
    }));
  }

  /**
   * Étapes 3 & 4 — Valide l'import brouillon :
   * 1. Persiste le lot, les produits et leurs QR codes en attente en transaction.
   * 2. Synchronise chaque fiche produit vers Dolibarr (série, lot, champs produit, SANS QR code).
   * 3. Retourne les produits avec leur QR code et les infos Dolibarr.
   * L'activation en masse des QR fait ensuite passer les produits en stock.
   */
  async validerEtSynchroniserProduits(
    items: Array<{
      id?: string;
      lot_import_id?: string;
      numero_serie: string;
      numero_lot: string;
      payload_qr?: string;
      code_qr?: string;
      aspects_techniques?: AspectsTechniquesProduit;
      entreprise?: string;
      categorie?: string;
      modele: string;
      combustible?: string;
      materiau?: string;
      prix_indicatif?: number;
      masse?: number;
      rendement?: number;
      economie_combustible?: number;
      dimensions?: string;
      conformite?: string;
      norme_reference?: string;
      chambre_combustion?: string;
      epaisseur_insert?: number;
      epaisseur_coque?: number;
      hauteur_pose_marmite?: number;
      duree_vie?: string;
      unites?: number;
      statut_conformite?: string;
      score_risque?: number;
      motifs_non_conformite?: string[];
    }>,
    nomFichier = 'import_produits_valide.xlsx',
  ) {
    if (!items || items.length === 0) {
      throw new BadRequestException('Aucun produit à valider.');
    }

    const lotImportIds = [
      ...new Set(
        items
          .map((item) => item.lot_import_id?.trim())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (lotImportIds.length > 1) {
      throw new BadRequestException(
        'Les produits à valider doivent provenir du même lot d’import.',
      );
    }

    const seriesVues = new Set<string>();
    const payloadsQr = new Map<string, string>();
    const codesQrParSerie = new Map<string, string>();
    const codesQrVus = new Set<string>();
    const payloadsVus = new Set<string>();
    for (const item of items) {
      const numeroSerie = item.numero_serie?.trim();
      const payload = item.payload_qr?.trim();
      const codeQr = item.code_qr?.trim();
      const numeroLot = item.numero_lot?.trim();
      if (!numeroSerie || !payload || !codeQr || !numeroLot) {
        throw new BadRequestException(
          'Chaque produit doit avoir un numéro de série, un lot et un QR code généré avant validation.',
        );
      }
      if (item.unites !== undefined && item.unites !== 1) {
        throw new BadRequestException(
          `Le produit "${numeroSerie}" doit représenter une seule unité. Envoyez une entrée et un QR code par unité.`,
        );
      }
      if (codeQr.length > 100) {
        throw new BadRequestException(
          'Le code QR dépasse la longueur autorisée.',
        );
      }
      if (seriesVues.has(numeroSerie)) {
        throw new BadRequestException(
          `Le numéro de série "${numeroSerie}" apparaît plusieurs fois dans la validation.`,
        );
      }
      if (codesQrVus.has(codeQr) || payloadsVus.has(payload)) {
        throw new BadRequestException(
          'Chaque produit doit avoir un code QR et un payload distincts.',
        );
      }
      seriesVues.add(numeroSerie);
      codesQrVus.add(codeQr);
      payloadsVus.add(payload);
      const verification = this.qrCodeGeneratorService.verifierPayload(payload);
      if (!verification.valide || verification.numero_serie !== numeroSerie) {
        throw new BadRequestException(
          `Le QR code fourni pour "${numeroSerie}" est invalide ou ne correspond pas au produit.`,
        );
      }
      payloadsQr.set(numeroSerie, payload);
      codesQrParSerie.set(numeroSerie, codeQr);
    }
    const ds = this.dataSource ?? this.produitsRepository.manager.connection;

    const savedProducts = await ds.transaction(async (manager) => {
      const lotImportRepo = manager.getRepository(LotImport);
      const lotProduitRepo = manager.getRepository(LotProduit);
      const produitRepo = manager.getRepository(Produit);
      const qrRepo = manager.getRepository(CodeQR);
      const serieParCodeQr = new Map(
        Array.from(codesQrParSerie, ([serie, code]) => [code, serie]),
      );
      const qrsExistants = await qrRepo.find({
        where: { code: In(Array.from(codesQrVus)) },
      });
      const qrExistantParCode = new Map(
        qrsExistants.map((qr) => [qr.code, qr]),
      );

      let lotImport: LotImport;
      const lotImportId = lotImportIds[0];
      if (lotImportId) {
        const importExistant = await lotImportRepo.findOne({
          where: { id: lotImportId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!importExistant) {
          throw new BadRequestException(
            `Le lot d’import "${lotImportId}" n’existe plus.`,
          );
        }
        lotImport = importExistant;
      } else {
        lotImport = await lotImportRepo.save(
          lotImportRepo.create({
            nom_fichier: nomFichier,
            empreinte_fichier:
              randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, ''),
            nombre_lignes: items.length,
            statut: StatutLotImport.EN_COURS,
          }),
        );
      }

      const lotsCache = new Map<string, LotProduit>();
      const result: Produit[] = [];

      for (const item of items) {
        const codeLot =
          item.numero_lot?.trim() || `LOT-${new Date().getFullYear()}-001`;
        let lotProduit = lotsCache.get(codeLot);
        if (!lotProduit) {
          lotProduit =
            (await lotProduitRepo.findOne({ where: { code_lot: codeLot } })) ??
            (await lotProduitRepo.save(
              lotProduitRepo.create({
                code_lot: codeLot,
                signature_caracteristiques: calculerSignatureCaracteristiques([
                  item.aspects_techniques?.type_foyer ?? item.categorie ?? '',
                  item.aspects_techniques?.materiaux_utilises ??
                    item.materiau ??
                    '',
                  item.aspects_techniques?.modeles_disponibles ?? item.modele,
                  item.aspects_techniques?.dimensions_principales ??
                    item.dimensions ??
                    '',
                ]),
              }),
            ));
          lotsCache.set(codeLot, lotProduit);
        }

        let produit = await produitRepo.findOne({
          where: { numero_serie: item.numero_serie.trim() },
          relations: { codeQr: true },
        });

        if (item.id && produit && produit.id !== item.id) {
          throw new BadRequestException(
            `Le numéro de série "${item.numero_serie}" ne correspond pas à l’identifiant PostgreSQL fourni.`,
          );
        }
        if (item.id && !produit) {
          throw new BadRequestException(
            `Le produit PostgreSQL "${item.id}" n’existe plus.`,
          );
        }

        if (!produit) {
          produit = await produitRepo.save(
            produitRepo.create({
              numero_serie: item.numero_serie.trim(),
              id_produit: item.numero_serie.trim().split('-').pop(),
              entreprise: item.entreprise || 'PHAOS',
              reference_lot: codeLot,
              lot_produit_id: lotProduit.id,
              lot_import_id: item.lot_import_id ?? lotImport.id,
              modele: item.modele,
              categorie: item.categorie,
              combustible: item.combustible,
              materiau: item.materiau,
              prix_indicatif: item.prix_indicatif,
              masse: item.masse,
              rendement: item.rendement,
              economie_combustible: item.economie_combustible,
              dimensions: item.dimensions,
              conformite: item.conformite?.trim() || 'Non renseignée',
              norme_reference:
                item.norme_reference ??
                item.aspects_techniques?.norme_reference ??
                null,
              aspects_techniques: item.aspects_techniques,
              chambre_combustion: item.chambre_combustion,
              epaisseur_insert: item.epaisseur_insert,
              epaisseur_coque: item.epaisseur_coque,
              hauteur_pose_marmite: item.hauteur_pose_marmite,
              duree_vie: item.duree_vie,
              unites: 1,
              statut_conformite:
                (item.statut_conformite as StatutConformite) ||
                StatutConformite.CONFORME,
              statut_stock: StatutStock.EN_ATTENTE,
              entrepot_id: ENTREPOT_DEFAUT_ID,
              score_risque: item.score_risque ?? 0,
              motifs_non_conformite: item.motifs_non_conformite ?? [],
            }),
          );
        }
        if (!produit.entrepot_id) {
          produit.entrepot_id = ENTREPOT_DEFAUT_ID;
        }

        const codeTexte = codesQrParSerie.get(produit.numero_serie);
        if (!codeTexte) {
          throw new BadRequestException(
            `Aucun code QR n’a été fourni pour "${produit.numero_serie}".`,
          );
        }
        let qrPourProduit: CodeQR | undefined;
        if (produit.code_qr_id) {
          if (produit.codeQr?.code !== codeTexte) {
            throw new BadRequestException(
              `Le produit "${produit.numero_serie}" possède déjà un autre QR code.`,
            );
          }
          qrPourProduit =
            produit.codeQr ??
            (await qrRepo.findOne({ where: { id: produit.code_qr_id } })) ??
            undefined;
          if (!qrPourProduit) {
            throw new BadRequestException(
              `Le QR code du produit "${produit.numero_serie}" est introuvable.`,
            );
          }
          if (
            qrPourProduit.produit_id &&
            qrPourProduit.produit_id !== produit.id
          ) {
            throw new BadRequestException(
              `Le QR code du produit "${produit.numero_serie}" est rattaché à un autre produit.`,
            );
          }
        } else {
          const qrExistant = qrExistantParCode.get(codeTexte);
          if (qrExistant?.produit_id && qrExistant.produit_id !== produit.id) {
            const serieAssociee = serieParCodeQr.get(codeTexte);
            throw new BadRequestException(
              `Le code QR fourni pour "${serieAssociee}" est déjà attribué à un autre produit.`,
            );
          }
          if (qrExistant) {
            qrPourProduit = qrExistant;
          } else {
            const pngBuffer =
              await this.qrCodeGeneratorService.genererPngBuffer(
                payloadsQr.get(produit.numero_serie)!,
              );
            const urlImage = await this.qrStorageService.sauvegarderImage(
              pngBuffer,
              codeTexte,
            );
            const qr = await qrRepo.save(
              qrRepo.create({
                code: codeTexte,
                statut: StatutCodeQr.NON_ATTRIBUE,
                url_image: urlImage,
                date_generation: new Date(),
                produit_id: produit.id,
              }),
            );
            qrPourProduit = qr;
          }
        }

        if (
          qrPourProduit.statut === StatutCodeQr.BLOQUE ||
          qrPourProduit.statut === StatutCodeQr.DISTRIBUE
        ) {
          throw new BadRequestException(
            `Le QR code du produit "${produit.numero_serie}" est dans un état qui interdit sa réactivation.`,
          );
        }

        if (qrPourProduit.statut !== StatutCodeQr.ACTIVE) {
          qrPourProduit.statut = StatutCodeQr.NON_ATTRIBUE;
        }
        qrPourProduit.produit_id = produit.id;
        qrPourProduit = await qrRepo.save(qrPourProduit);

        produit.code_qr_id = qrPourProduit.id;
        produit.codeQr = qrPourProduit;
        if (
          produit.statut_stock === StatutStock.EN_ATTENTE ||
          qrPourProduit.statut === StatutCodeQr.NON_ATTRIBUE
        ) {
          produit.statut_stock = StatutStock.EN_STOCK;
        }
        produit = await produitRepo.save(produit);

        result.push(produit);
      }

      lotImport.statut = StatutLotImport.VALIDE;
      lotImport.nombre_lignes = Math.max(lotImport.nombre_lignes, items.length);
      await lotImportRepo.save(lotImport);

      return result;
    });

    // Synchronisation Dolibarr (sans QR code) et récupération des infos consolidées
    const produitsConsolides: Array<{
      id: string;
      numero_serie: string;
      numero_lot: string;
      modele: string;
      unites: number;
      code_qr: string | null;
      statut_qr: string;
      url_image_qr: string | null;
      dolibarr: {
        id_produit_dolibarr: string | null;
        numero_serie: string;
        numero_lot: string;
        modele: string;
        unites: number;
        dolibarr_synchronise: boolean;
        dolibarr_erreur?: string;
      };
    }> = [];
    const fichesDolibarr = new Map<
      string,
      {
        id: string;
        numero_serie: string;
        numero_lot: string;
        modele: string;
      }
    >();
    // Synchronisation Dolibarr en parallèle borné : chaque produit demande
    // 2 appels (création + relecture de la fiche) ; en série, un lot de
    // plusieurs centaines de produits prenait plusieurs minutes.
    const consoliderProduit = async (
      produit: (typeof savedProducts)[number],
    ) => {
      let dolibarrSync = false;
      let dolibarrErreur: string | undefined = this.dolibarrService
        ? undefined
        : 'Service Dolibarr indisponible.';

      if (this.dolibarrService) {
        try {
          const resDolibarr =
            await this.dolibarrService.envoyerFicheProduit(produit);
          produit.id_produit_dolibarr = resDolibarr.id_dolibarr;
          await this.produitsRepository.update(produit.id, {
            id_produit_dolibarr: resDolibarr.id_dolibarr,
          });
          const fiche = await this.dolibarrService.recupererFicheProduitParId(
            resDolibarr.id_dolibarr,
          );
          const options = fiche.array_options as
            Record<string, unknown> | undefined;
          const numeroSerieDolibarr = String(fiche.ref ?? '').trim();
          const numeroLotDolibarr = String(
            fiche.numero_lot_phaos ??
              options?.options_numero_lot_phaos ??
              options?.numero_lot_phaos ??
              produit.reference_lot ??
              produit.lotProduit?.code_lot ??
              '',
          ).trim();
          const modeleDolibarr = String(fiche.label ?? '').trim();
          if (!numeroSerieDolibarr) {
            throw new Error(
              `La fiche Dolibarr "${resDolibarr.id_dolibarr}" ne contient pas le numéro de série attendu.`,
            );
          }
          if (!modeleDolibarr) {
            throw new Error(
              `La fiche Dolibarr "${resDolibarr.id_dolibarr}" ne contient pas le modèle attendu.`,
            );
          }
          fichesDolibarr.set(produit.id, {
            id: String(fiche.id ?? resDolibarr.id_dolibarr),
            numero_serie: numeroSerieDolibarr,
            numero_lot: numeroLotDolibarr,
            modele: modeleDolibarr,
          });
          dolibarrSync = true;
        } catch (err) {
          dolibarrErreur =
            err instanceof Error ? err.message : 'Erreur Dolibarr';
        }
      }

      const recharge = await this.produitsRepository.findOne({
        where: { id: produit.id },
        relations: { codeQr: true, lotProduit: true },
      });
      const ficheDolibarr = fichesDolibarr.get(produit.id);

      return {
        id: recharge?.id ?? produit.id,
        numero_serie: recharge?.numero_serie ?? produit.numero_serie,
        numero_lot:
          recharge?.lotProduit?.code_lot ??
          recharge?.reference_lot ??
          produit.reference_lot ??
          '',
        modele: recharge?.modele ?? produit.modele,
        unites: recharge?.unites ?? produit.unites ?? 1,
        code_qr: recharge?.codeQr?.code ?? produit.codeQr?.code ?? null,
        statut_qr:
          recharge?.codeQr?.statut ?? produit.codeQr?.statut ?? 'non-attribue',
        url_image_qr:
          recharge?.codeQr?.url_image ?? produit.codeQr?.url_image ?? null,
        dolibarr: {
          id_produit_dolibarr:
            ficheDolibarr?.id ??
            recharge?.id_produit_dolibarr ??
            produit.id_produit_dolibarr ??
            null,
          numero_serie:
            ficheDolibarr?.numero_serie ??
            recharge?.numero_serie ??
            produit.numero_serie,
          numero_lot:
            ficheDolibarr?.numero_lot ??
            recharge?.reference_lot ??
            produit.reference_lot ??
            '',
          modele: ficheDolibarr?.modele ?? recharge?.modele ?? produit.modele,
          unites: recharge?.unites ?? produit.unites ?? 1,
          dolibarr_synchronise: dolibarrSync,
          ...(dolibarrErreur ? { dolibarr_erreur: dolibarrErreur } : {}),
        },
      };
    };
    produitsConsolides.push(
      ...(await executerAvecConcurrence(savedProducts, consoliderProduit)),
    );

    return {
      total: produitsConsolides.length,
      produits: produitsConsolides,
    };
  }

  /**
   * Tâche 5.3 — Applique le déclassement et le blocage irréversible d'un
   * produit mis au rebut et de son CodeQR associé ("Matériel rebuté").
   */
  async marquerProduitEtQrRebuteDefinitif(
    manager: import('typeorm').EntityManager,
    produit: Produit,
  ): Promise<void> {
    const prodRepo = manager.getRepository(Produit);
    const qrRepo = manager.getRepository(CodeQR);

    produit.statut_stock = StatutStock.REFORME;
    await prodRepo.save(produit);

    if (produit.code_qr_id) {
      await qrRepo.update(
        { id: produit.code_qr_id },
        { statut: StatutCodeQr.BLOQUE },
      );
    }
  }
}
