import {
  Injectable,
  Logger,
  ConflictException,
  NotFoundException,
  BadRequestException,
  BadGatewayException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  In,
  Repository,
  FindOptionsRelations,
  FindOptionsWhere,
} from 'typeorm';
import { Organization } from './entities/organization.entity';
import { CompanyProfile } from './entities/company-profile.entity';
import { MinistryProfile } from './entities/ministry-profile.entity';
import { DonorProfile } from './entities/donor-profile.entity';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { Produit } from '../products/entities/produit.entity';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import {
  OrganizationType,
  AuditAction,
} from '../../common/enums';
import { AuditService } from '../audit/audit.service';
import { TiersDolibarrService } from '../dolibarr/application/tiers-dolibarr.service';
import { DolibarrService } from '../dolibarr/dolibarr/dolibarr.service';
import { ProjetsService } from '../projets/projets.service';

@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(CompanyProfile)
    private readonly companyProfileRepository: Repository<CompanyProfile>,
    @InjectRepository(MinistryProfile)
    private readonly ministryProfileRepository: Repository<MinistryProfile>,
    @InjectRepository(DonorProfile)
    private readonly donorProfileRepository: Repository<DonorProfile>,
    @InjectRepository(LotProduit)
    private readonly lotProduitRepository: Repository<LotProduit>,
    @InjectRepository(Produit)
    private readonly produitRepository: Repository<Produit>,
    private readonly auditService: AuditService,
    private readonly tiersDolibarrService: TiersDolibarrService,
    private readonly projetsService: ProjetsService,
    @Optional() private readonly dolibarrService?: DolibarrService,
  ) {}

  /** Relations chargées systématiquement lors d'une lecture d'organisation. */
  private readonly lectureRelations: FindOptionsRelations<Organization> = {
    companyProfile: true,
    ministryProfile: true,
    donorProfile: true,
    subscriptions: {
      plan: {
        planFeatures: {
          feature: true,
        },
      },
    },
  };

  async create(dto: CreateOrganizationDto, authorId?: string): Promise<Organization> {
    const where: FindOptionsWhere<Organization>[] = [
      { name: dto.name },
      { code: dto.code },
    ];
    const existing = await this.orgRepository.findOne({ where });
    if (existing) {
      throw new ConflictException(
        `Une organisation avec ce nom (${dto.name}) ou ce code (${dto.code}) existe déjà.`,
      );
    }

    const estInstitution =
      dto.type === OrganizationType.MINISTERE ||
      dto.type === OrganizationType.BAILLEUR;

    // Validation anticipée : aucun compte n'est créé si un projet sélectionné
    // n'existe pas, afin d'éviter une organisation orpheline.
    if (estInstitution && dto.projet_ids !== undefined) {
      await this.projetsService.verifierProjetsExistants(dto.projet_ids);
    }

    // Validation anticipée des lots de produits sélectionnés dans le
    // formulaire de création d'entreprise (compte responsable fournisseur).
    const lotsProduit = await this.chargerLotsRattachables(dto.lot_produit_ids);

    // Synchronisation Dolibarr (/thirdparties) des entreprises. Elle est
    // volontairement effectuée après le rattachement des projets pour les
    // comptes Ministère/Bailleur, afin que le tiers porte bien les
    // identifiants de projets dans ses champs personnalisés.
    //
    // Pour un Ministère ou un Bailleur, l'indisponibilité de Dolibarr ne doit
    // jamais empêcher la création du compte : la synchronisation est alors
    // rejouable et sera rattachée lors de la validation Superadmin.
    let dolibarrTiersId = dto.dolibarrTiersId;
    if (
      dto.synchroniserDolibarr === true &&
      !dolibarrTiersId &&
      !estInstitution
    ) {
      try {
        dolibarrTiersId = await this.tiersDolibarrService.synchroniserEntreprise({
          nom: dto.name,
          formeJuridique: dto.formeJuridique,
          siegeSocial: dto.address,
          activite: dto.activite,
          responsableNom: dto.responsableNom,
          contactResponsable: dto.contactResponsable,
          email: dto.email,
          typeClient: dto.typeClient,
        });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        throw new BadGatewayException(
          `Synchronisation Dolibarr impossible pour l'entreprise « ${dto.name} » : ${message}`,
        );
      }
    }

    if (
      dto.type === OrganizationType.ENTREPRISE &&
      lotsProduit.length > 0 &&
      !dolibarrTiersId
    ) {
      throw new BadGatewayException(
        'Les lots ne peuvent être rattachés qu’après la synchronisation de l’entreprise et l’obtention de son ID Dolibarr.',
      );
    }

    const org = this.orgRepository.create({
      name: dto.name,
      code: dto.code,
      type: dto.type,
      email: dto.email,
      phone: dto.phone ?? dto.contactResponsable,
      address: dto.address,
      formeJuridique: dto.formeJuridique,
      activite: dto.activite,
      responsableNom: dto.responsableNom,
      contactResponsable: dto.contactResponsable,
      dolibarrTiersId,
    });

    const savedOrg = await this.orgRepository.save(org);

    // Création conditionnelle des profils selon le type
    if (dto.type === OrganizationType.ENTREPRISE && dto.companyProfile) {
      const profile = this.companyProfileRepository.create({
        ...dto.companyProfile,
        organizationId: savedOrg.id,
      });
      await this.companyProfileRepository.save(profile);
    } else if (dto.type === OrganizationType.MINISTERE && dto.ministryProfile) {
      const profile = this.ministryProfileRepository.create({
        ...dto.ministryProfile,
        organizationId: savedOrg.id,
      });
      await this.ministryProfileRepository.save(profile);
    } else if (dto.type === OrganizationType.BAILLEUR && dto.donorProfile) {
      const profile = this.donorProfileRepository.create({
        ...dto.donorProfile,
        organizationId: savedOrg.id,
      });
      await this.donorProfileRepository.save(profile);
    }

    // Rattachement des lots de produits sélectionnés : l'ID de l'entreprise est
    // propagé sur les lots et sur le code entreprise des produits concernés.
    if (dto.type === OrganizationType.ENTREPRISE && lotsProduit.length > 0) {
      await this.rattacherLotsProduit(savedOrg, lotsProduit);
    }

    // Rattachement des projets au compte Ministère/Bailleur. La relation est
    // portée par les colonnes `projets.ministere_id` / `projets.bailleur_id`.
    if (
      (dto.type === OrganizationType.MINISTERE ||
        dto.type === OrganizationType.BAILLEUR) &&
      dto.projet_ids !== undefined
    ) {
      await this.projetsService.lierProjetsAOrganisation(
        savedOrg.id,
        dto.type,
        dto.projet_ids,
        savedOrg.name,
      );
    }

    // Le tiers Dolibarr d'une institution est synchronisé après le rattachement
    // des projets : il porte ainsi les `projet_ids` et reste non bloquant.
    if (
      estInstitution &&
      (dto.synchroniserDolibarr === true || Boolean(dolibarrTiersId))
    ) {
      await this.synchroniserTiersInstitutionnel(savedOrg);
    }

    await this.auditService.log({
      userId: authorId,
      action: AuditAction.ORGANIZATION_CREATE,
      entity: 'Organization',
      entityId: savedOrg.id,
      organizationId: savedOrg.id,
      details: {
        name: savedOrg.name,
        code: savedOrg.code,
        type: savedOrg.type,
        dolibarrTiersId: savedOrg.dolibarrTiersId,
      },
    });

    return this.findById(savedOrg.id);
  }

  async findAll(type?: OrganizationType): Promise<Organization[]> {
    const qb = this.orgRepository.createQueryBuilder('org')
      .leftJoinAndSelect('org.companyProfile', 'companyProfile')
      .leftJoinAndSelect('org.ministryProfile', 'ministryProfile')
      .leftJoinAndSelect('org.donorProfile', 'donorProfile')
      .leftJoinAndSelect('org.subscriptions', 'subscriptions')
      .orderBy('org.createdAt', 'DESC');

    if (type) {
      qb.where('org.type = :type', { type });
    }

    const organisations = await qb.getMany();
    await Promise.all(
      organisations.map((org) => this.enrichirCompteInstitutionnel(org)),
    );
    return organisations;
  }

  async findById(id: string): Promise<Organization> {
    const where: FindOptionsWhere<Organization> = { id };
    const org = await this.orgRepository.findOne({
      where,
      relations: this.lectureRelations,
    });
    if (!org) {
      throw new NotFoundException(`Organisation avec l'identifiant "${id}" introuvable.`);
    }
    return this.enrichirCompteInstitutionnel(org);
  }

  /**
   * Complète un compte Ministère/Bailleur avec :
   * - les projets qu'il porte (`projet_ids`) ;
   * - l'union de leurs régions (`regions`).
   *
   * Ces champs sont calculés : aucune colonne supplémentaire n'est nécessaire.
   */
  private async enrichirCompteInstitutionnel(
    org: Organization,
  ): Promise<Organization> {
    if (
      org.type !== OrganizationType.MINISTERE &&
      org.type !== OrganizationType.BAILLEUR
    ) {
      return org;
    }

    try {
      const projets = await this.projetsService.listerParOrganisation(
        org.id,
        org.type,
      );
      org.projet_ids = projets.map((projet) => projet.id);
      org.regions = [
        ...new Set(projets.flatMap((projet) => projet.regions ?? [])),
      ].sort((a, b) => a.localeCompare(b, 'fr'));
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Projets du compte institutionnel ${org.id} indisponibles : ${message}`,
      );
      org.projet_ids = org.projet_ids ?? [];
      org.regions = org.regions ?? [];
    }

    return org;
  }

  async findByCode(code: string): Promise<Organization | null> {
    const where: FindOptionsWhere<Organization> = { code };
    const relations: FindOptionsRelations<Organization> = {
      companyProfile: true,
      ministryProfile: true,
      donorProfile: true,
    };
    return this.orgRepository.findOne({ where, relations });
  }

  /**
   * Suppression logique utilisée pour compenser une création couplée
   * entreprise + responsable lorsque la création du compte échoue.
   */
  async deleteById(id: string): Promise<void> {
    await this.orgRepository.softDelete({ id });
    await this.auditService.log({
      action: AuditAction.ORGANIZATION_UPDATE,
      entity: 'Organization',
      entityId: id,
      organizationId: id,
      details: { suppressionCompensation: true },
    });
  }

  /**
   * Charge et valide les lots de produits sélectionnés dans le formulaire
   * entreprise. Un lot déjà rattaché à une autre entreprise est refusé afin
   * d'éviter tout changement silencieux de propriétaire.
   */
  private async chargerLotsRattachables(
    ids?: string[],
    organisationId?: string,
  ): Promise<LotProduit[]> {
    const identifiants = [
      ...new Set((ids ?? []).map((id) => id.trim()).filter(Boolean)),
    ];
    if (identifiants.length === 0) return [];

    const lots = await this.lotProduitRepository.find({
      where: { id: In(identifiants) },
    });
    if (lots.length !== identifiants.length) {
      const trouves = new Set(lots.map((lot) => lot.id));
      const inconnus = identifiants.filter((id) => !trouves.has(id));
      throw new NotFoundException(
        `Lot(s) de produits introuvable(s) : ${inconnus.join(', ')}.`,
      );
    }

    const lotConflit = lots.find(
      (lot) =>
        lot.id_entreprise_ref && lot.id_entreprise_ref !== organisationId,
    );
    if (lotConflit) {
      throw new ConflictException(
        `Le lot de produits "${lotConflit.code_lot}" est déjà rattaché à une autre entreprise.`,
      );
    }

    return lots;
  }

  /**
   * Rattache les lots à l'entreprise puis met à jour le code entreprise des
   * produits concernés. Aucune colonne supplémentaire n'est nécessaire :
   * le lien fort est porté par `lots_produit.id_entreprise_ref`.
   */
  private async rattacherLotsProduit(
    organisation: Organization,
    lots: LotProduit[],
  ): Promise<void> {
    for (const lot of lots) {
      if (!organisation.dolibarrTiersId || !this.dolibarrService) {
        throw new BadGatewayException(
          `Impossible de synchroniser le lot "${lot.code_lot}" : ID ou service Dolibarr indisponible.`,
        );
      }

      const produits = await this.produitRepository.find({
        where: { lot_produit_id: lot.id },
      });

      if (produits.length > 0) {
        await this.dolibarrService.rattacherEntrepriseEtResponsableAuLot(
          produits,
          {
            entrepriseNom: organisation.name,
            responsableNom: organisation.responsableNom,
            dolibarrTiersId: organisation.dolibarrTiersId,
            lotCode: lot.code_lot,
          },
        );
      }

      lot.id_entreprise_ref = organisation.id;
      await this.lotProduitRepository.save(lot);

      const aMettreAJour = produits.filter(
        (produit) => produit.entreprise !== organisation.code,
      );
      if (aMettreAJour.length > 0) {
        for (const produit of aMettreAJour) {
          produit.entreprise = organisation.code;
        }
        await this.produitRepository.save(aMettreAJour);
      }
    }
  }

  async update(id: string, dto: UpdateOrganizationDto, authorId?: string): Promise<Organization> {
    const org = await this.findById(id);

    // Validation anticipée des projets avant toute écriture.
    if (
      dto.projet_ids !== undefined &&
      (org.type === OrganizationType.MINISTERE ||
        org.type === OrganizationType.BAILLEUR)
    ) {
      await this.projetsService.verifierProjetsExistants(dto.projet_ids);
    }

    const lotsProduit =
      org.type === OrganizationType.ENTREPRISE
        ? await this.chargerLotsRattachables(dto.lot_produit_ids, org.id)
        : [];
    if (
      org.type === OrganizationType.ENTREPRISE &&
      lotsProduit.length > 0 &&
      !(dto.dolibarrTiersId ?? org.dolibarrTiersId)
    ) {
      throw new BadGatewayException(
        'Les lots ne peuvent être rattachés qu’après la synchronisation de l’entreprise et l’obtention de son ID Dolibarr.',
      );
    }

    if (dto.name && dto.name !== org.name) {
      const existing = await this.orgRepository.findOne({ where: { name: dto.name } });
      if (existing) {
        throw new ConflictException(`Le nom "${dto.name}" est déjà utilisé.`);
      }
      org.name = dto.name;
    }

    if (dto.email !== undefined) org.email = dto.email;
    if (dto.phone !== undefined) org.phone = dto.phone;
    if (dto.address !== undefined) org.address = dto.address;
    if (dto.formeJuridique !== undefined) org.formeJuridique = dto.formeJuridique;
    if (dto.activite !== undefined) org.activite = dto.activite;
    if (dto.responsableNom !== undefined) org.responsableNom = dto.responsableNom;
    if (dto.contactResponsable !== undefined) org.contactResponsable = dto.contactResponsable;
    if (dto.dolibarrTiersId !== undefined) org.dolibarrTiersId = dto.dolibarrTiersId;
    if (dto.isActive !== undefined) org.isActive = dto.isActive;

    await this.orgRepository.save(org);

    if (org.type === OrganizationType.ENTREPRISE && lotsProduit.length > 0) {
      await this.rattacherLotsProduit(org, lotsProduit);
    }

    // Mise à jour des profils liés
    if (org.type === OrganizationType.ENTREPRISE && dto.companyProfile) {
      let profile = await this.companyProfileRepository.findOne({ where: { organizationId: id } });
      if (!profile) {
        profile = this.companyProfileRepository.create({ ...dto.companyProfile, organizationId: id });
      } else {
        Object.assign(profile, dto.companyProfile);
      }
      await this.companyProfileRepository.save(profile);
    } else if (org.type === OrganizationType.MINISTERE && dto.ministryProfile) {
      let profile = await this.ministryProfileRepository.findOne({ where: { organizationId: id } });
      if (!profile) {
        profile = this.ministryProfileRepository.create({ ...dto.ministryProfile, organizationId: id });
      } else {
        Object.assign(profile, dto.ministryProfile);
      }
      await this.ministryProfileRepository.save(profile);
    } else if (org.type === OrganizationType.BAILLEUR && dto.donorProfile) {
      let profile = await this.donorProfileRepository.findOne({ where: { organizationId: id } });
      if (!profile) {
        profile = this.donorProfileRepository.create({ ...dto.donorProfile, organizationId: id });
      } else {
        Object.assign(profile, dto.donorProfile);
      }
      await this.donorProfileRepository.save(profile);
    }

    if (
      (org.type === OrganizationType.MINISTERE ||
        org.type === OrganizationType.BAILLEUR) &&
      dto.projet_ids !== undefined
    ) {
      await this.projetsService.lierProjetsAOrganisation(
        org.id,
        org.type,
        dto.projet_ids,
        org.name,
      );

      // Le tiers Dolibarr déjà existant est mis à jour avec la nouvelle liste
      // de projets. En l'absence de tiers, la synchronisation sera tentée lors
      // de la validation Superadmin.
      if (org.dolibarrTiersId) {
        await this.synchroniserTiersInstitutionnel(org);
      }
    }

    await this.auditService.log({
      userId: authorId,
      action: AuditAction.ORGANIZATION_UPDATE,
      entity: 'Organization',
      entityId: org.id,
      organizationId: org.id,
      details: dto,
    });

    return this.findById(id);
  }

  /**
   * Persiste l'identifiant du tiers Dolibarr sur l'organisation sans réécrire
   * l'ensemble de ses champs (utilisé après une synchronisation non bloquante).
   */
  async enregistrerTiersDolibarr(id: string, tiersId: string): Promise<void> {
    await this.orgRepository.update(id, { dolibarrTiersId: tiersId });
  }

  /**
   * (Ré)synchronise le tiers Dolibarr d'un compte Ministère/Bailleur en y
   * rattachant l'ensemble de ses projets.
   *
   * Méthode volontairement non bloquante : une indisponibilité de Dolibarr ne
   * doit ni empêcher la création du compte, ni empêcher sa validation finale
   * par le Superadmin. La synchronisation sera rejouable plus tard.
   */
  private async synchroniserTiersInstitutionnel(
    org: Organization,
  ): Promise<void> {
    if (
      org.type !== OrganizationType.MINISTERE &&
      org.type !== OrganizationType.BAILLEUR
    ) {
      return;
    }

    try {
      const projets = await this.projetsService.listerParOrganisation(
        org.id,
        org.type,
      );
      const tiers = await this.tiersDolibarrService.recupererOuLierTiersProjet({
        typeTiers:
          org.type === OrganizationType.MINISTERE ? 'ministere' : 'bailleur',
        nom: org.name,
        identifiantPhaos: org.id,
        identifiantDolibarr: org.dolibarrTiersId,
        projetIds: projets.map((projet) => projet.id),
      });

      const tiersId = String(tiers.id);
      if (tiersId && org.dolibarrTiersId !== tiersId) {
        org.dolibarrTiersId = tiersId;
        await this.enregistrerTiersDolibarr(org.id, tiersId);
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Synchronisation Dolibarr de l'institution « ${org.name} » ignorée : ${message}`,
      );
    }
  }
}
