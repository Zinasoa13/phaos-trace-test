import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { User } from '../identity/users/entities/user.entity';
import {
  Produit,
  StatutConformite,
  StatutStock,
} from '../products/entities/produit.entity';
import { verifierAccesProduit } from '../products/product-access';
import { RoleName } from '../../common/enums';
import { CodeQR, StatutCodeQr } from '../qr/entities/code-qr.entity';
import { PiecePreuve, TypeSourcePiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { Projet, StatutDelaiProjet } from '../projets/entities/projet.entity';
import { ProjetRegion } from '../projets/entities/projet-region.entity';
import {
  Beneficiaire,
  CanalMenage,
  StatutAchatMenage,
  StatutVenteMenage,
  StatutValidationMenage,
  TypeOperationMenage,
} from '../beneficiaires/entities/beneficiaire.entity';
import { Entrepot, ENTREPOT_DEFAUT_ID } from '../entrepots/entities/entrepot.entity';
import {
  CanalDistribution,
  Distribution,
  StatutPaiementDistribution,
  StatutSynchronisationDolibarr,
} from './entities/distribution.entity/distribution.entity';
import { CreateDistributionDto } from './dto/create-distribution.dto';
import { DistributionDolibarrSyncProcessor } from './distribution-dolibarr-sync.processor';
import {
  AlerteAnomalie,
  CouleurAlerte,
  GraviteAlerte,
  StatutAlerte,
  TypeAnomalie,
} from '../qr/entities/alerte-anomalie.entity';
import { definirGravite } from '../alertes/gravite-alerte';
import {
  controlerIntegriteQrMouvement,
  signalerAnomalieQr,
  signalerQrInconnu,
} from '../qr/qr-integrity.helper';

interface FichierDistributionStocke {
  nom: string;
  chemin: string;
  url: string;
  typeMime: string;
}

export interface ProjetDistributionOption {
  id: string;
  nom: string;
  titre: string;
  regions: string[];
  nom_bailleur: string | null;
  nom_ministere: string | null;
  bailleur: { id: string; name: string } | null;
  ministere: { id: string; name: string } | null;
}

export interface MenageDistributionOption {
  id: string;
  nom_chef_menage: string;
  nom_complet: string;
  cin: string | null;
  telephone: string | null;
  numero_serie: string | null;
  region: string | null;
  district: string | null;
  commune: string | null;
  localite: string | null;
  adresse: string | null;
  nombre_personnes: number | null;
  nombre_adultes: number | null;
  nombre_enfants: number | null;
  projet_id: string | null;
  distribution_id: string | null;
  achat_validee: boolean;
  projet: { id: string; titre: string } | null;
  distribution: { id: string; nom_projet: string | null } | null;
}

export interface ProduitDistributionOption {
  id: string;
  numero_serie: string;
  modele: string;
  codeQr: { id: string; code: string } | null;
}

@Injectable()
export class DistributionsService {
  private readonly logger = new Logger(DistributionsService.name);
  private readonly repertoireStockage = path.resolve(
    process.cwd(),
    process.env.PROOF_STORAGE_PATH ||
      process.env.INVENTAIRE_STORAGE_PATH ||
      'uploads/preuves',
  );

  constructor(
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    @Optional()
    private readonly distributionDolibarrSyncProcessor?: DistributionDolibarrSyncProcessor,
  ) {}

  private async enregistrerAnomalie(
    manager: EntityManager,
    type: TypeAnomalie,
    description: string,
    metadata: Record<string, unknown>,
    references: { produitId?: string; codeQrId?: string; numeroSerie?: string } = {},
  ): Promise<void> {
    const gravite = definirGravite(type);
    const repo = manager.getRepository(AlerteAnomalie);
    await repo.save(repo.create({
      type_anomalie: type,
      gravite: gravite.gravite as GraviteAlerte,
      niveau_gravite: gravite.niveau_gravite,
      couleur: gravite.couleur as CouleurAlerte,
      statut: StatutAlerte.OUVERTE,
      description,
      produit_id: references.produitId,
      code_qr_id: references.codeQrId,
      numero_serie: references.numeroSerie,
      mouvement_id:
        typeof metadata.mouvement_id === 'string'
          ? metadata.mouvement_id
          : undefined,
      mouvement_type:
        typeof metadata.mouvement === 'string' ? metadata.mouvement : undefined,
      metadata: {
        ...metadata,
        niveau_gravite: gravite.niveau_gravite,
        score_risque: Math.max(
          Number(metadata.score_risque ?? 0),
          gravite.score_risque_minimum,
        ),
        score_risque_minimum: gravite.score_risque_minimum,
      },
    }));
  }

  /**
   * Liste les distributions enregistrées (vue Import / Export > Distribution).
   * Filtres optionnels par canal et par région.
   */
  async lister(filtres?: {
    canal?: CanalDistribution;
    region?: string;
    limite?: number;
  }): Promise<Distribution[]> {
    const qb = this.dataSource
      .getRepository(Distribution)
      .createQueryBuilder('distribution')
      .leftJoinAndSelect('distribution.produit', 'produit')
      .leftJoinAndSelect('produit.codeQr', 'codeQr')
      .leftJoinAndSelect('distribution.menage', 'menage')
      .leftJoinAndSelect('distribution.piecesPreuve', 'preuve')
      .orderBy('distribution.date_distribution', 'DESC')
      .take(filtres?.limite ?? 500);

    if (filtres?.canal) {
      qb.andWhere('distribution.canal = :canal', { canal: filtres.canal });
    }
    if (filtres?.region) {
      qb.andWhere('distribution.region ILIKE :region', {
        region: `%${filtres.region}%`,
      });
    }

    return qb.getMany();
  }

  /**
   * État des quotas par projet, à partir des quotas régionaux :
   * `complet` quand tous les foyers prévus sont distribués, et la liste des
   * régions (en minuscules) dont le quota est atteint.
   */
  private async chargerEtatQuotas(
    manager: EntityManager = this.dataSource.manager,
  ): Promise<
    Map<string, { complet: boolean; regionsCompletes: Set<string> }>
  > {
    const lignes = await manager.getRepository(ProjetRegion).find();
    const totaux = new Map<
      string,
      { quota: number; distribues: number; regionsCompletes: Set<string> }
    >();
    for (const ligne of lignes) {
      const total = totaux.get(ligne.projet_id) ?? {
        quota: 0,
        distribues: 0,
        regionsCompletes: new Set<string>(),
      };
      const quota = Number(ligne.quota_foyers) || 0;
      const distribues = Number(ligne.foyers_distribues) || 0;
      total.quota += quota;
      total.distribues += distribues;
      if (quota > 0 && distribues >= quota && ligne.region?.trim()) {
        total.regionsCompletes.add(ligne.region.trim().toLowerCase());
      }
      totaux.set(ligne.projet_id, total);
    }
    return new Map(
      Array.from(totaux.entries()).map(([projetId, total]) => [
        projetId,
        {
          complet: total.quota > 0 && total.distribues >= total.quota,
          regionsCompletes: total.regionsCompletes,
        },
      ]),
    );
  }

  /**
   * Projets disponibles pour le formulaire de distribution.
   * Chaque entrée expose un identifiant et un libellé prêt à afficher.
   */
  async listerProjetsDisponibles(): Promise<ProjetDistributionOption[]> {
    const [projetsTous, quotas] = await Promise.all([
      this.dataSource.getRepository(Projet).find({
        relations: { bailleur: true, ministere: true },
        order: { titre: 'ASC' },
      }),
      this.chargerEtatQuotas(),
    ]);
    // Un projet dont le quota de foyers est atteint n'est plus proposé.
    const projets = projetsTous.filter(
      (projet) => !quotas.get(projet.id)?.complet,
    );

    return projets.map((projet) => ({
      id: projet.id,
      nom: projet.titre,
      titre: projet.titre,
      regions: projet.regions ?? [],
      nom_bailleur: projet.nom_bailleur ?? null,
      nom_ministere: projet.nom_ministere ?? null,
      bailleur: projet.bailleur
        ? { id: projet.bailleur.id, name: projet.bailleur.name }
        : null,
      ministere: projet.ministere
        ? { id: projet.ministere.id, name: projet.ministere.name }
        : null,
    }));
  }

  /** Produits en stock munis d'un QR actif, sélectionnables pour une distribution. */
  async listerProduitsDisponibles(): Promise<ProduitDistributionOption[]> {
    const produits = await this.dataSource
      .getRepository(Produit)
      .createQueryBuilder('produit')
      .leftJoinAndMapOne(
        'produit.codeQr',
        CodeQR,
        'codeQr',
        'codeQr.produit_id = produit.id',
      )
      .where('produit.statut_stock = :statutStock', {
        statutStock: StatutStock.EN_STOCK,
      })
      .leftJoin('produit.distribution', 'distribution')
      .andWhere('distribution.id IS NULL')
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM vente_produits venteProduit WHERE venteProduit.produit_id = produit.id)',
      )
      .andWhere('produit.statut_conformite IN (:...statutsConformes)', {
        statutsConformes: [
          StatutConformite.CONFORME,
          StatutConformite.VALIDE,
        ],
      })
      .andWhere('produit.unites > 0')
      .andWhere('codeQr.statut = :statutQr', {
        statutQr: StatutCodeQr.ACTIVE,
      })
      .orderBy('produit.numero_serie', 'ASC')
      .getMany();

    return produits.map((produit) => ({
      id: produit.id,
      numero_serie: produit.numero_serie,
      modele: produit.modele,
      codeQr: produit.codeQr
        ? { id: produit.codeQr.id, code: produit.codeQr.code }
        : null,
    }));
  }

  /**
   * Ménages enregistrés proposés au formulaire, filtrables par projet.
   */
  async listerMenagesDisponibles(
    projetId?: string,
  ): Promise<MenageDistributionOption[]> {
    const qb = this.dataSource
      .getRepository(Beneficiaire)
      .createQueryBuilder('menage')
      .leftJoinAndSelect('menage.projet', 'projet')
      .leftJoinAndSelect('menage.distribution', 'distribution')
      .where('menage.canal = :canalDisponible', {
        canalDisponible: CanalMenage.NON_DEFINI,
      })
      .andWhere('menage.distribution_id IS NULL')
      .andWhere('menage.statut_vente = :statutVenteDisponible', {
        statutVenteDisponible: StatutVenteMenage.NON_VALIDEE,
      })
      .orderBy('menage.date_creation', 'DESC');

    if (projetId?.trim()) {
      qb.andWhere('menage.projet_id = :projetId', {
        projetId: projetId.trim(),
      });
    }

    const [menagesTous, quotas] = await Promise.all([
      qb.getMany(),
      this.chargerEtatQuotas(),
    ]);
    // Les ménages d'un projet (ou d'une région du projet) dont le quota est
    // atteint ne sont plus proposés à la distribution.
    const menages = menagesTous.filter((menage) => {
      if (!menage.projet_id) return true;
      const etat = quotas.get(menage.projet_id);
      if (!etat) return true;
      if (etat.complet) return false;
      const region = (menage.faritra ?? menage.region ?? '')
        .trim()
        .toLowerCase();
      return !region || !etat.regionsCompletes.has(region);
    });

    return menages.map((menage) => {
      const nomComplet =
        menage.anarana_sy_fanampiny_loham_pianakaviana?.trim() ||
        menage.nom_chef_menage?.trim() ||
        menage.nom?.trim() ||
        'Ménage sans nom';

      return {
        id: menage.id,
        nom_chef_menage: menage.nom_chef_menage,
        nom_complet: nomComplet,
        cin:
          menage.cin ??
          menage.laharan_ny_karapanondro ??
          menage.laharana_telefaonina ??
          null,
        telephone:
          menage.telephone ?? menage.laharana_telefaonina ?? null,
        numero_serie: menage.numero_serie ?? null,
        region: menage.faritra ?? menage.region ?? null,
        district: menage.distrika ?? menage.district ?? null,
        commune: menage.kaominina ?? menage.commune ?? null,
        localite:
          menage.fokontany ?? menage.village ?? menage.adiresy_mazava ?? null,
        adresse: menage.adresse ?? menage.adiresy_mazava ?? null,
        nombre_personnes:
          menage.nombre_personnes ?? menage.isan_ny_ao_an_trano ?? null,
        nombre_adultes: menage.nombre_adultes ?? menage.lehibe ?? null,
        nombre_enfants: menage.nombre_enfants ?? menage.ankizy ?? null,
        projet_id: menage.projet_id ?? null,
        distribution_id: menage.distribution_id ?? null,
        achat_validee: menage.achat_validee,
        projet: menage.projet
          ? { id: menage.projet.id, titre: menage.projet.titre }
          : null,
        distribution: menage.distribution
          ? {
              id: menage.distribution.id,
              nom_projet: menage.distribution.nom_projet ?? null,
            }
          : null,
      };
    });
  }

  async creer(
    dto: CreateDistributionDto,
    fichiers: Express.Multer.File[],
    utilisateur: User,
    facturePaiement?: Express.Multer.File,
  ): Promise<Distribution> {
    const fichiersValides = (fichiers || []).filter(
      (fichier) => Buffer.isBuffer(fichier.buffer) && fichier.buffer.length > 0,
    );
    if (!dto.produit_id && !dto.code_qr && !dto.numero_serie) {
      throw new BadRequestException('Fournissez produit_id, code_qr ou numero_serie.');
    }

    const fichiersStockes: FichierDistributionStocke[] = [];
    let factureStockee: FichierDistributionStocke | undefined;
    let distributionPersisted = false;
    try {
      for (const fichier of fichiersValides) {
        fichiersStockes.push(await this.persisterFichier(fichier));
      }
      if (facturePaiement?.buffer?.length) {
        factureStockee = await this.persisterFichier(facturePaiement);
      }

      const distributionEnregistree = await this.dataSource.transaction(async (manager) => {
        const produits = manager.getRepository(Produit);
        const codesQr = manager.getRepository(CodeQR);
        let produitId = dto.produit_id;
        let qrIdFourni: string | undefined;
        if (dto.numero_serie) {
          const parNumero = await produits.findOne({ where: { numero_serie: dto.numero_serie } });
          if (!parNumero) throw new NotFoundException('Produit non trouvé');
          if (produitId && parNumero && produitId !== parNumero.id) {
            throw new BadRequestException('Les références produit fournies sont incohérentes.');
          }
          produitId = parNumero?.id || produitId;
        }
        if (dto.code_qr) {
          const qr = await codesQr.findOne({
            where: [{ code: dto.code_qr }, ...(this.estUuid(dto.code_qr) ? [{ id: dto.code_qr }] : [])],
          });
          if (!qr) {
            await signalerQrInconnu(
              this.dataSource.getRepository(AlerteAnomalie),
              {
                codeQr: dto.code_qr,
                produitId,
                numeroSerie: dto.numero_serie,
                typeMouvement: 'DISTRIBUTION',
                userId: utilisateur?.id,
              },
            );
            throw new ConflictException(
              `QR code inconnu "${dto.code_qr}" : aucune correspondance en base PHAOS. La validation est bloquée.`,
            );
          }
          qrIdFourni = qr.id;
          const idDepuisQr = qr.produit_id || (await produits.findOne({ where: { code_qr_id: qr.id } }))?.id;
          if (!idDepuisQr) throw new NotFoundException('Produit non trouvé');
          if (produitId && idDepuisQr && produitId !== idDepuisQr) {
            throw new BadRequestException('Les références produit fournies sont incohérentes.');
          }
          produitId = idDepuisQr || produitId;
        }
        if (!produitId) throw new NotFoundException('Produit non trouvé');

        const produit = await produits.createQueryBuilder('produit')
          .where('produit.id = :produitId', { produitId })
          .setLock('pessimistic_write')
          .getOne();
        if (!produit) throw new NotFoundException('Produit non trouvé');
        const produitAvecLot = await produits.findOne({
          where: { id: produit.id },
          relations: { lotProduit: true },
        });
        const roleUtilisateur =
          typeof utilisateur.role === 'string'
            ? utilisateur.role
            : utilisateur.role?.name;
        const entrepriseProduit =
          produitAvecLot?.lotProduit?.id_entreprise_ref ?? null;
        const agentTerrainSansOrganisation =
          String(roleUtilisateur) === RoleName.AGENT_TERRAIN &&
          !utilisateur.organizationId;
        const produitEncoreSurEntrepotDefaut =
          produit.entrepot_id === ENTREPOT_DEFAUT_ID;
        if (entrepriseProduit) {
          verifierAccesProduit(utilisateur, entrepriseProduit);
        } else if (
          !agentTerrainSansOrganisation ||
          !produitEncoreSurEntrepotDefaut
        ) {
          // Produit non rattaché à une entreprise : seul un agent terrain sans
          // organisation peut le distribuer tant qu'il est encore sur
          // l'entrepôt Dolibarr par défaut. L'agent terrain reste sans
          // organisation et n'est jamais synchronisé vers les tiers Dolibarr.
          verifierAccesProduit(utilisateur, null);
        }

        const qrProduit = produit.code_qr_id
          ? await codesQr.createQueryBuilder('qr').where('qr.id = :id', { id: produit.code_qr_id })
              .setLock('pessimistic_write').getOne()
          : await codesQr.createQueryBuilder('qr').where('qr.produit_id = :id', { id: produit.id })
              .setLock('pessimistic_write').getOne();
        if (qrIdFourni && qrProduit?.id !== qrIdFourni) {
          throw new ConflictException('Le QR code fourni n’est pas celui rattaché à ce produit.');
        }

        // Contrôle d'intégrité QR : inconnu ou doublon bloquant avant toute validation.
        await controlerIntegriteQrMouvement({
          produit,
          codeQrRepository: this.dataSource.getRepository(CodeQR),
          alerteRepository: this.dataSource.getRepository(AlerteAnomalie),
          typeMouvement: 'DISTRIBUTION',
          userId: utilisateur?.id,
        });

        if (produit.statut_stock === StatutStock.DISTRIBUE || qrProduit?.statut === StatutCodeQr.DISTRIBUE) {
          await signalerAnomalieQr(
            {
              produit,
              codeQrRepository: this.dataSource.getRepository(CodeQR),
              alerteRepository: this.dataSource.getRepository(AlerteAnomalie),
              typeMouvement: 'DISTRIBUTION',
              userId: utilisateur?.id,
            },
            TypeAnomalie.DOUBLON_QR_CODE,
            `Doublon de QR code détecté pour le produit ${produit.numero_serie} : déjà distribué.`,
            qrProduit,
          );
          throw new ConflictException('Ce produit a déjà été distribué.');
        }
        if (produit.statut_stock !== StatutStock.EN_STOCK) {
          throw new ConflictException('Ce produit n’est pas éligible : il doit être en stock.');
        }
        if (
          produit.statut_conformite !== StatutConformite.CONFORME &&
          produit.statut_conformite !== StatutConformite.VALIDE
        ) {
          throw new ConflictException(
            'Ce produit n’est pas éligible : sa conformité doit être validée.',
          );
        }
        if (!qrProduit || qrProduit.statut !== StatutCodeQr.ACTIVE) {
          throw new ConflictException('Le QR code du produit doit être actif pour permettre sa distribution.');
        }
        const unitesDistribuees = produit.unites ?? 1;
        if (!Number.isInteger(unitesDistribuees) || unitesDistribuees <= 0) {
          throw new ConflictException(
            'La quantité du foyer est invalide et ne peut pas être distribuée.',
          );
        }
        const dateCaptureAppareil = new Date(dto.date_capture_appareil);
        if (dateCaptureAppareil.getTime() > Date.now() + 5 * 60 * 1000) {
          throw new BadRequestException('La date de capture appareil ne peut pas être dans le futur.');
        }

        const projetAssocie = await manager.getRepository(Projet).findOne({
          where: { id: dto.projet_id },
          relations: { bailleur: true, ministere: true },
        });
        if (!projetAssocie) {
          throw new NotFoundException(`Projet "${dto.projet_id}" introuvable.`);
        }

        const menageId = dto.menage_id || dto.beneficiaire_id;
        if (!menageId) {
          throw new BadRequestException('Sélectionnez un ménage bénéficiaire importé.');
        }
        const menageCible = await manager.getRepository(Beneficiaire).findOne({
          where: { id: menageId },
          relations: { projet: true },
        });
        if (!menageCible) {
          throw new NotFoundException(`Ménage "${menageId}" introuvable.`);
        }
        if (menageCible.projet_id && menageCible.projet_id !== projetAssocie.id) {
          throw new BadRequestException(
            'Le ménage sélectionné n’appartient pas au projet choisi.',
          );
        }

        const nomComplet = this.tronquer(
          menageCible.anarana_sy_fanampiny_loham_pianakaviana ||
            menageCible.nom_chef_menage ||
            menageCible.nom ||
            'Ménage sans nom',
          255,
        );
        const morceauxNom = nomComplet.split(/\s+/).filter(Boolean);
        const nomMenage = this.tronquer(morceauxNom[0] || 'Ménage', 150);
        const prenomMenage = this.tronquer(
          morceauxNom.slice(1).join(' ') || nomMenage,
          150,
        );
        const pieceIdentite = this.tronquer(
          menageCible.cin ||
            menageCible.laharan_ny_karapanondro ||
            menageCible.laharana_telefaonina ||
            menageCible.numero_serie ||
            'Non renseignée',
          120,
        );
        const regionMenageSource =
          dto.region?.trim() ||
          menageCible.faritra?.trim() ||
          menageCible.region?.trim() ||
          projetAssocie.regions?.[0]?.trim();
        if (!regionMenageSource) {
          throw new BadRequestException(
            'La région du ménage ou du projet est requise pour enregistrer la distribution.',
          );
        }
        const regionMenage = this.tronquer(regionMenageSource, 150);
        const etatQuota = (await this.chargerEtatQuotas(manager)).get(
          projetAssocie.id,
        );
        if (
          etatQuota &&
          (etatQuota.complet ||
            etatQuota.regionsCompletes.has(regionMenage.trim().toLowerCase()))
        ) {
          throw new BadRequestException(
            etatQuota.complet
              ? `Le quota de foyers du projet « ${projetAssocie.titre} » est atteint : aucune nouvelle distribution n’est possible.`
              : `Le quota de foyers du projet « ${projetAssocie.titre} » est atteint pour la région ${regionMenage}.`,
          );
        }
        const districtMenage = this.tronquer(
          menageCible.distrika || menageCible.district || 'Non renseigné',
          150,
        );
        const communeMenage = this.tronquer(
          menageCible.kaominina || menageCible.commune || 'Non renseignée',
          150,
        );
        const localiteMenage = this.tronquer(
          menageCible.fokontany ||
            menageCible.village ||
            menageCible.adiresy_mazava ||
            'Non renseignée',
          255,
        );
        const bailleurResolu =
          projetAssocie.bailleur?.name ||
          projetAssocie.nom_bailleur ||
          projetAssocie.ministere?.name ||
          projetAssocie.nom_ministere ||
          'Non rattaché';

        const distribution = manager.create(Distribution, {
          canal: dto.canal,
          produit_id: produit.id,
          menage_id: menageCible.id,
          menage: menageCible,
          produit,
          beneficiaire: nomComplet,
          nom_beneficiaire: nomMenage,
          prenom_beneficiaire: prenomMenage,
          piece_identite: pieceIdentite,
          nom_projet: projetAssocie.titre,
          type_projet: 'Distribution directe',
          responsable_financement: bailleurResolu,
          responsable_distributeur: this.nomUtilisateur(utilisateur),
          region: regionMenage,
          commune: communeMenage,
          district: districtMenage,
          localite: localiteMenage,
          prix: dto.canal === 'subventionne' ? dto.prix : null,
          statut_paiement: dto.canal === 'subventionne'
            ? dto.statut_paiement
            : StatutPaiementDistribution.NON_APPLICABLE,
          latitude: dto.latitude,
          longitude: dto.longitude,
          facture_paiement_url: factureStockee?.url || dto.facture_paiement_url || null,
          precision_gps: dto.precision_gps ?? null,
          date_capture_appareil: dateCaptureAppareil,
          // Horodatage métier généré par le serveur, distinct du temps du terminal.
          date_distribution: new Date(),
          dolibarr_sync_status: StatutSynchronisationDolibarr.EN_ATTENTE,
          dolibarr_sync_error: null,
        });
        const distributionEnregistree = await manager.save(Distribution, distribution);

        if (
          dto.canal === CanalDistribution.SUBVENTIONNE &&
          !distributionEnregistree.facture_paiement_url
        ) {
          await this.enregistrerAnomalie(
            manager,
            TypeAnomalie.MANQUE_PREUVE_FACTURE,
            'Facture de paiement manquante pour le mouvement DISTRIBUTION_SUBVENTIONNEE.',
            {
              mouvement: 'DISTRIBUTION_SUBVENTIONNEE',
              mouvement_id: distributionEnregistree.id,
              document_manquant: 'Facture de paiement',
            },
            { produitId: produit.id, codeQrId: qrProduit.id, numeroSerie: produit.numero_serie },
          );
        }

        const preuves = fichiersStockes.map((fichier) => manager.create(PiecePreuve, {
          type_source: TypeSourcePiecePreuve.DISTRIBUTION,
          url_fichier: fichier.url,
          type_mime: fichier.typeMime,
          distribution_id: distributionEnregistree.id,
          source_type: 'distribution',
          source_id: distributionEnregistree.id,
          date_capture: new Date(),
        }));
        await manager.save(PiecePreuve, preuves);

        produit.statut_stock = StatutStock.DISTRIBUE;
        qrProduit.statut = StatutCodeQr.DISTRIBUE;
        await produits.save(produit);
        await codesQr.save(qrProduit);

        if (produit.entrepot_id) {
          const entrepotRepo = manager.getRepository(Entrepot);
          const entrepot = await entrepotRepo.findOne({
            where: { id: produit.entrepot_id },
            lock: { mode: 'pessimistic_write' },
          });
          if (!entrepot) {
            throw new ConflictException(
              'L’entrepôt associé au produit est introuvable.',
            );
          }
          const stockAvant = Number(entrepot.stock_disponible ?? 0);
          const soldeCalcule = stockAvant - unitesDistribuees;
          entrepot.stock_disponible = soldeCalcule;
          await entrepotRepo.save(entrepot);

          if (stockAvant < unitesDistribuees) {
            const detailsStock = {
              entrepot_id: entrepot.id,
              lot_id: produit.lot_produit_id ?? null,
              numero_lot: produit.reference_lot ?? null,
              stock_disponible: stockAvant,
              volume_requis: unitesDistribuees,
              solde_calcule: soldeCalcule,
              distribution_id: distributionEnregistree.id,
              mouvement: 'DISTRIBUTION',
              mouvement_id: distributionEnregistree.id,
            };
            await this.enregistrerAnomalie(
              manager,
              TypeAnomalie.LOT_INSUFFISANT,
              `Lot insuffisant : ${stockAvant} unité(s) disponible(s) pour ${unitesDistribuees} requise(s).`,
              detailsStock,
              { produitId: produit.id, codeQrId: qrProduit.id, numeroSerie: produit.numero_serie },
            );
            produit.score_risque = Math.max(
              Number(produit.score_risque ?? 0),
              definirGravite(TypeAnomalie.LOT_INSUFFISANT).score_risque_minimum,
            );
          }
          if (soldeCalcule < 0) {
            entrepot.alerte_regularisation_stock = true;
            await entrepotRepo.save(entrepot);
            await this.enregistrerAnomalie(
              manager,
              TypeAnomalie.STOCK_NEGATIF,
              `Le stock de l’entrepôt ${entrepot.id} est passé à ${soldeCalcule} après la distribution.`,
              {
                entrepot_id: entrepot.id,
                lot_id: produit.lot_produit_id ?? null,
                numero_lot: produit.reference_lot ?? null,
                stock_avant: stockAvant,
                volume_sortie: unitesDistribuees,
                solde_calcule: soldeCalcule,
                distribution_id: distributionEnregistree.id,
                mouvement: 'DISTRIBUTION',
                mouvement_id: distributionEnregistree.id,
                regularisation_requise: true,
              },
              { produitId: produit.id, codeQrId: qrProduit.id, numeroSerie: produit.numero_serie },
            );
            produit.score_risque = Math.max(
              Number(produit.score_risque ?? 0),
              definirGravite(TypeAnomalie.STOCK_NEGATIF).score_risque_minimum,
            );
          }
          if (stockAvant < unitesDistribuees) {
            await produits.save(produit);
          }
        }

        const beneficiaireRepo = manager.getRepository(Beneficiaire);
        menageCible.statut_achat = StatutAchatMenage.VALIDEE;
        menageCible.statut_validation = StatutValidationMenage.VALIDEE;
        menageCible.type_operation = TypeOperationMenage.DISTRIBUTION;
        menageCible.canal = CanalMenage.DISTRIBUTION;
        menageCible.achat_validee = true;
        menageCible.produit_id = produit.id;
        menageCible.distribution_id = distributionEnregistree.id;
        menageCible.projet_id = projetAssocie.id;
        menageCible.latitude = dto.latitude;
        menageCible.longitude = dto.longitude;
        menageCible.region = regionMenage;
        await beneficiaireRepo.save(menageCible);

        const projetRegion = await manager
          .getRepository(ProjetRegion)
          .createQueryBuilder('pr')
          .where('pr.projet_id = :projetId', { projetId: projetAssocie.id })
          .andWhere('LOWER(TRIM(pr.region)) = LOWER(TRIM(:region))', {
            region: regionMenage,
          })
          .setLock('pessimistic_write')
          .getOne();

        if (projetRegion) {
          projetRegion.foyers_distribues =
            (projetRegion.foyers_distribues ?? 0) + 1;
          projetRegion.quota_atteint =
            projetRegion.foyers_distribues >= projetRegion.quota_foyers;
          await manager.getRepository(ProjetRegion).save(projetRegion);
        }

        // Rattache le projet à la distribution créée. Dans le modèle actuel,
        // un projet ne porte qu'une distribution : c'est ce lien qui matérialise
        // le chaînage Ménage → Distribution → Projet → Ministère/Bailleur.
        projetAssocie.distribution_id = distributionEnregistree.id;
        const dateEnregistrement =
          distributionEnregistree.date_distribution ?? new Date();
        const debutFenetre = projetAssocie.date_debut_distribution
          ? new Date(projetAssocie.date_debut_distribution)
          : null;
        const finFenetre =
          projetAssocie.date_fin_distribution ||
          projetAssocie.date_distribution_prevue
            ? new Date(
                (projetAssocie.date_fin_distribution ||
                  projetAssocie.date_distribution_prevue)!,
              )
            : null;
        const estHorsFenetre =
          (debutFenetre !== null && dateEnregistrement < debutFenetre) ||
          (finFenetre !== null && dateEnregistrement > finFenetre);
        if (estHorsFenetre) {
          projetAssocie.hors_fenetre_distribution = true;
          projetAssocie.statut_delai = StatutDelaiProjet.EN_RETARD;
        } else {
          projetAssocie.hors_fenetre_distribution = false;
          projetAssocie.statut_delai = StatutDelaiProjet.A_TEMPS;
        }
        await manager.getRepository(Projet).save(projetAssocie);

        produit.codeQr = qrProduit;
        distributionEnregistree.produit = produit;
        distributionEnregistree.piecesPreuve = preuves;
        return distributionEnregistree;
      });
      distributionPersisted = true;
      const eventPayload = {
        distribution_id: distributionEnregistree.id,
        produit_id: distributionEnregistree.produit_id,
        acteur_id: utilisateur.id,
        beneficiaire_id: distributionEnregistree.menage_id ?? null,
        projet_id: dto.projet_id,
        date_distribution: distributionEnregistree.date_distribution,
        latitude: distributionEnregistree.latitude,
        longitude: distributionEnregistree.longitude,
        region: distributionEnregistree.region,
      };
      this.eventEmitter.emit('distribution.enregistree', eventPayload);
      this.eventEmitter.emit('stock.mouvement', {
        mouvement_id: distributionEnregistree.id,
        type: 'sortie_distribution',
        produit_ids: [distributionEnregistree.produit_id],
        latitude: distributionEnregistree.latitude,
        longitude: distributionEnregistree.longitude,
        region: distributionEnregistree.region,
        date: distributionEnregistree.date_distribution,
      });
      const distributionSynchronisee =
        await this.distributionDolibarrSyncProcessor?.synchroniserDistribution(
          distributionEnregistree.id,
        );
      if (distributionSynchronisee) {
        Object.assign(distributionEnregistree, distributionSynchronisee);
      }
      try {
        this.eventEmitter.emit('distribution.confirmed', {
          ...eventPayload,
        });
      } catch (error) {
        this.logger.error(
          `Échec d'émission de l'événement distribution.confirmed pour ${distributionEnregistree.id}.`,
          error instanceof Error ? error.stack : undefined,
        );
      }
      return distributionEnregistree;
    } catch (error) {
      this.logger.warn(
        `Échec de traitement de la distribution pour le produit ${dto.produit_id}: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
      );
      if (!distributionPersisted) {
        for (const fichier of [
          ...fichiersStockes,
          ...(factureStockee ? [factureStockee] : []),
        ]) {
          try {
            await fs.rm(fichier.chemin, { force: true });
          } catch (cleanupError) {
            this.logger.warn(
              `Impossible de supprimer le fichier temporaire ${fichier.chemin}: ${
                cleanupError instanceof Error
                  ? cleanupError.message
                  : String(cleanupError)
              }`,
            );
          }
        }
      }
      throw error;
    }
  }

  private tronquer(valeur: string | null | undefined, longueurMax: number): string {
    return (valeur || '').trim().slice(0, longueurMax);
  }

  private estUuid(valeur: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valeur);
  }

  private async persisterFichier(fichier: Express.Multer.File): Promise<FichierDistributionStocke> {
    await fs.mkdir(this.repertoireStockage, { recursive: true });
    const extensions: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/heic': '.heic',
      'image/heif': '.heif',
      'application/pdf': '.pdf',
    };
    const typeMime = fichier.mimetype.toLowerCase();
    const nom = `distribution_${Date.now()}_${randomUUID()}${extensions[typeMime] || '.jpg'}`;
    const chemin = path.join(this.repertoireStockage, nom);
    await fs.writeFile(chemin, fichier.buffer);
    const baseUrl = process.env.APP_URL || process.env.PUBLIC_BASE_URL || 'http://localhost:3000';

    return {
      nom,
      chemin,
      url: `${baseUrl.replace(/\/+$/, '')}/uploads/preuves/${nom}`,
      typeMime,
    };
  }

  private nomUtilisateur(utilisateur: User, nomFourni?: string): string {
    const nom = `${utilisateur.firstName || ''} ${utilisateur.lastName || ''}`.trim();
    return nom || utilisateur.username || utilisateur.email || nomFourni?.trim() || 'Agent de distribution';
  }
}
