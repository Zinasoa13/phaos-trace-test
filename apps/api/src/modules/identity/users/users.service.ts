import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  BadGatewayException,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, FindOptionsRelations, FindOptionsWhere, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateUserByAdminDto } from './dto/create-user-by-admin.dto';
import { CreateAgentTerrainDto } from './dto/create-agent-terrain.dto';
import { CreateEnterpriseWithManagerDto } from '../auth/dto/create-enterprise-with-manager.dto';
import { ChangePasswordDto } from '../auth/dto/change-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateMonProfilDto } from './dto/update-mon-profil.dto';
import { normaliserTelephoneMadagascar } from '../../../common/utils/telephone-madagascar';
import { CreateMinistereDto } from './dto/create-ministere.dto';
import { UpdateRevendeurDto } from './dto/update-revendeur.dto';
import { UpdateOrganizationDto } from '../../organizations/dto/update-organization.dto';
import { RolesService } from '../roles/roles.service';
import { OrganizationsService } from '../../organizations/organizations.service';
import { ProjetsService } from '../../projets/projets.service';
import { PasswordHasherService } from '../../../infrastructure/security/password-hasher.service';
import { PasswordHashService } from '../../../infrastructure/security/password-hash.service';
import { PasswordGeneratorService } from '../../../infrastructure/security/password-generator.service';
import { TiersDolibarrService } from '../../dolibarr/application/tiers-dolibarr.service';
import { AuditService } from '../../audit/audit.service';
import { AbonnementsService } from '../../abonnements/abonnements/abonnements.service';
import { Abonnement } from '../../abonnements/entities/abonnement.entity';
import { MailService } from '../../mail/mail.service';
import { DolibarrService } from '../../dolibarr/dolibarr/dolibarr.service';
import { LotProduit } from '../../products/entities/lot-produit.entity';
import {
  Produit,
  StatutVenteProduit,
} from '../../products/entities/produit.entity';

export interface ProduitStockRevendeur {
  produit_id: string;
  numero_serie: string;
  statut: 'EN_STOCK_CHEZ_REVENDEUR' | 'VENDU';
  date_cession: Date;
  date_vente_finale: Date | null;
}
import {
  RoleName,
  OrganizationType,
  AgentType,
  AuditAction,
} from '../../../common/enums';
import { Organization } from '../../organizations/entities/organization.entity';
import { CreateOrganizationDto } from '../../organizations/dto/create-organization.dto';
import { Entrepot } from '../../entrepots/entities/entrepot.entity';
import { MinistryProfile } from '../../organizations/entities/ministry-profile.entity';
import { DonorProfile } from '../../organizations/entities/donor-profile.entity';
import { UserSession } from '../sessions/entities/user-session.entity';
import { AuditLog } from '../../audit/entities/audit-log.entity';
import { Projet } from '../../projets/entities/projet.entity';
import { randomUUID } from 'crypto';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly rolesService: RolesService,
    private readonly organizationsService: OrganizationsService,
    private readonly passwordHasher: PasswordHasherService,
    private readonly passwordHashService: PasswordHashService,
    private readonly passwordGeneratorService: PasswordGeneratorService,
    private readonly tiersDolibarrService: TiersDolibarrService,
    private readonly projetsService: ProjetsService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
    private readonly abonnementsService: AbonnementsService,
    private readonly eventEmitter: EventEmitter2,
    @Optional()
    private readonly mailService?: MailService,
    @Optional()
    private readonly dolibarrService?: DolibarrService,
  ) {}

  private async rattacherLotEtDolibarrSiResponsable(
    roleName: string,
    organization: Organization | undefined,
    responsableNom: string,
    lotId?: string,
  ): Promise<void> {
    if (roleName !== RoleName.RESPONSABLE_ENTREPRISE || !organization || !lotId) return;
    const lotRepo = this.dataSource.getRepository(LotProduit);
    const lot = await lotRepo.findOne({ where: { id: lotId } });
    if (!lot) return;

    if (!organization.dolibarrTiersId || !this.dolibarrService) {
      throw new BadGatewayException(
        'Le rattachement produit requiert un ID d’entreprise Dolibarr et le service de synchronisation.',
      );
    }

    const produits = await this.dataSource.getRepository(Produit).find({
      where: { lot_produit_id: lot.id },
    });
    if (produits.length > 0) {
      await this.dolibarrService.rattacherEntrepriseEtResponsableAuLot(produits, {
        entrepriseNom: organization.name,
        responsableNom,
        dolibarrTiersId: organization.dolibarrTiersId,
        lotCode: lot.code_lot,
      });
    }
    await lotRepo.update(lot.id, { id_entreprise_ref: organization.id });
  }

  /**
   * Persiste un utilisateur et, si son rôle est éligible (RESPONSABLE_ENTREPRISE, MINISTERE),
   * active automatiquement son abonnement initial d'un mois dans une transaction atomique.
   * Si l'activation de l'abonnement échoue, la création de l'utilisateur est annulée (rollback).
   */
  private async persisterUtilisateurAvecAbonnement(params: {
    userData: Partial<User>;
    roleName: RoleName | string;
    authorId?: string;
    auditDetails: Record<string, unknown>;
  }): Promise<User> {
    const { savedUser, abonnementCree } = await this.dataSource.transaction(
      async (manager) => {
        const userRepo = manager.getRepository(User);
        const entiteUtilisateur = userRepo.create(params.userData);
        const saved = await userRepo.save(entiteUtilisateur);

        let abonnement: Abonnement | undefined;
        if (this.abonnementsService.estRoleEligible(params.roleName)) {
          const dateCreationCompte = saved.createdAt ?? new Date();
          abonnement = await this.abonnementsService.activerAbonnementInitial(
            saved.id,
            {
              dateDebut: dateCreationCompte,
              manager,
            },
          );
        }

        return { savedUser: saved, abonnementCree: abonnement };
      },
    );

    // Journal d'audit création utilisateur (sans mot de passe en clair)
    await this.auditService.log({
      userId: params.authorId,
      action: AuditAction.USER_CREATE,
      entity: 'User',
      entityId: savedUser.id,
      organizationId: savedUser.organizationId,
      details: {
        ...params.auditDetails,
        abonnementId: abonnementCree?.id,
      },
    });

    // Émission de l'événement interne uniquement après commit transactionnel réussi
    if (abonnementCree) {
      this.eventEmitter.emit('user.client.created', {
        utilisateurId: savedUser.id,
        abonnementId: abonnementCree.id,
        role: params.roleName,
        organizationId: savedUser.organizationId,
        authorId: params.authorId,
        dateDebut: abonnementCree.date_debut,
        dateExpiration: abonnementCree.date_expiration,
        pourcentageRestant: abonnementCree.pourcentage_restant,
        statut: abonnementCree.statut,
      });
    }

    return this.findById(savedUser.id);
  }

  /** Résout le rôle cible à partir de son nom français ou de son UUID. */
  private async resoudreRole(role?: string, idRole?: string) {
    if (role) {
      const roleTrouve = await this.rolesService.findByName(role as RoleName);
      if (!roleTrouve) {
        throw new NotFoundException(`Rôle "${role}" introuvable.`);
      }
      return roleTrouve;
    }
    if (idRole) {
      return this.rolesService.findById(idRole);
    }
    throw new BadRequestException("Le rôle de l'utilisateur est obligatoire.");
  }

  /**
   * Garde explicite : seuls MINISTERE et RESPONSABLE_ENTREPRISE peuvent être
   * synchronisés comme tiers Dolibarr. Un AGENT_TERRAIN reste exclusivement
   * local à la base PostgreSQL PHAOS.
   */
  private estRoleSynchronisableDolibarr(roleName: string): boolean {
    const decisionDolibarr = this.dolibarrService?.peutSynchroniserTiers(roleName);
    if (decisionDolibarr !== undefined) return decisionDolibarr;
    return (
      roleName === RoleName.MINISTERE ||
      roleName === RoleName.RESPONSABLE_ENTREPRISE
    );
  }

  /**
   * Crée un Agent terrain (AGENT_TERRAIN) uniquement dans la base PHAOS.
   * Contrat strict : nom, prénoms, téléphone et code PIN à 4 chiffres.
   */
  async creerAgentTerrain(
    dto: CreateAgentTerrainDto,
    authorId: string,
  ): Promise<User> {
    const { utilisateur } = await this.createByAdmin(
      {
        role: RoleName.AGENT_TERRAIN,
        nom: dto.nom.trim(),
        prenoms: dto.prenoms.trim(),
        telephone: dto.telephone.trim(),
        code_pin: dto.code_pin.trim(),
        type_agent: AgentType.INTERNE,
      },
      authorId,
    );
    return utilisateur;
  }

  /**
   * Crée un compte utilisateur à l'initiative du Superadmin.
   * Le mot de passe temporaire est auto-généré (CSPRNG 16 caractères) et retourné
   * en clair une seule fois dans la réponse HTTP — il n'est JAMAIS journalisé.
   *
   * @param dto       Données de création (sans champ password)
   * @param authorId  UUID du Superadmin effectuant la création
   * @returns         L'utilisateur créé + le mot de passe temporaire en clair
   */
  async createByAdmin(
    dto: CreateUserByAdminDto,
    authorId: string,
    options: { allowResponsableEntreprise?: boolean } = {},
  ): Promise<{
    utilisateur: User;
    motDePasseTemporaire: string;
    emailEnvoye: boolean;
    erreurEmail?: string;
  }> {
    const role = await this.resoudreRole(dto.role, dto.id_role);
    if (
      role.name === RoleName.RESPONSABLE_ENTREPRISE &&
      !options.allowResponsableEntreprise
    ) {
      throw new BadRequestException(
        'La création de RESPONSABLE_ENTREPRISE est réservée au flux de création couplée d’entreprise (POST /api/v1/auth/entreprises), et non à POST /api/v1/users.',
      );
    }
    const telephone = dto.telephone?.trim() || undefined;
    const prenoms = (dto.prenoms ?? dto.prenom ?? '').trim();
    const estAgentTerrain = role.name === RoleName.AGENT_TERRAIN;
    const estResponsableProduit = role.name === RoleName.RESPONSABLE_PRODUIT;
    const estCompteMobilePin = estAgentTerrain || estResponsableProduit;

    if (!prenoms) {
      throw new BadRequestException('Les prénoms sont obligatoires.');
    }

    if (estCompteMobilePin) {
      if (!telephone) {
        throw new BadRequestException(
          estResponsableProduit
            ? 'Le numéro de téléphone est obligatoire pour un Responsable produit.'
            : "Le numéro de téléphone est obligatoire pour un Agent terrain.",
        );
      }
      if (!dto.code_pin || !/^\d{4}$/.test(dto.code_pin.trim())) {
        throw new BadRequestException(
          'Le code PIN doit contenir exactement 4 chiffres.',
        );
      }
    }

    if (telephone) {
      const existingTel = await this.userRepository.findOne({
        where: [{ telephone }, { phoneNumber: telephone }],
        withDeleted: true,
      });
      if (existingTel) {
        throw new ConflictException(`Le numéro de téléphone "${telephone}" est déjà utilisé.`);
      }
    }

    const baseDigits = telephone ? telephone.replace(/\D/g, '') : '';
    const prefixeCompte = estResponsableProduit ? 'produit' : 'agent';
    const identifiantTechnique = `${prefixeCompte}_${baseDigits || randomUUID().slice(0, 8)}_${randomUUID().slice(0, 4)}`;
    const username = estCompteMobilePin
      ? identifiantTechnique
      : dto.nom_utilisateur?.trim() ||
        (baseDigits ? `user_${baseDigits}` : `user_${Date.now()}`);
    const email = estCompteMobilePin
      ? `${username}@phaos.local`
      : dto.email?.trim() || `${username}@phaos.local`;

    // 1. Unicité username & email
    const existingUsername = await this.userRepository.findOne({ where: { username } });
    if (existingUsername) {
      throw new ConflictException(`Le nom d'utilisateur "${username}" est déjà utilisé.`);
    }
    const existingEmail = await this.userRepository.findOne({ where: { email } });
    if (existingEmail) {
      throw new ConflictException(`L'adresse email "${email}" est déjà utilisée.`);
    }

    const agentType = estAgentTerrain
      ? dto.type_agent ?? AgentType.INTERNE
      : dto.type_agent;

    // 3. Validation de l'organisation et cohérence métier
    let organization: Organization | null = null;
    if (dto.id_organisation) {
      organization = await this.organizationsService.findById(dto.id_organisation);
    }
    this.validateRoleAndOrganizationCoherence(role.name, organization);

    // 4. Synchronisation Dolibarr (non bloquante).
    // Pour un Ministère, la liaison institutionnelle est privilégiée et
    // le nom de l'organisation sert de raison sociale par défaut.
    const estInstitution = role.name === RoleName.MINISTERE;
    // Validation anticipée : aucun utilisateur n'est créé si un projet
    // sélectionné n'existe pas.
    if (estInstitution && dto.projet_ids !== undefined) {
      await this.projetsService.verifierProjetsExistants(dto.projet_ids);
    }
    // Un agent terrain n'est ni un client ni un prospect : aucune
    // synchronisation Dolibarr et aucun ID tiers. La synchronisation est
    // réservée aux profils MINISTERE et RESPONSABLE_ENTREPRISE.
    const synchronisationDolibarrAutorisee =
      this.estRoleSynchronisableDolibarr(role.name);
    const nomTiers = synchronisationDolibarrAutorisee
      ? dto.nom_tiers?.trim() ||
        (estInstitution ? organization?.name?.trim() : undefined)
      : undefined;

    let dolibarrTiersId: string | undefined = synchronisationDolibarrAutorisee
      ? dto.dolibarr_tiers_id
      : undefined;
    if (nomTiers) {
      try {
        if (estInstitution) {
          const tiers = await this.tiersDolibarrService.recupererOuLierTiersProjet({
            typeTiers: 'ministere',
            nom: nomTiers,
            identifiantPhaos: organization?.id,
            identifiantDolibarr: dto.dolibarr_tiers_id || organization?.dolibarrTiersId,
            projetIds: dto.projet_ids,
          });
          dolibarrTiersId = String(tiers.id);
        } else {
          const idTiers = await this.tiersDolibarrService.synchroniserTiers(
            nomTiers,
            dto.type_client ?? 'client',
            {
              email: dto.email_tiers,
              phone: dto.telephone_tiers,
              address: dto.adresse,
              zip: dto.code_postal,
              town: dto.ville,
            },
          );
          dolibarrTiersId = String(idTiers);
        }
        this.logger.log(
          `Tiers Dolibarr ${dolibarrTiersId} lié à l'utilisateur ${username}`,
        );

        // Conserve la liaison Dolibarr sur l'organisation institutionnelle.
        if (estInstitution && organization && dolibarrTiersId) {
          try {
            await this.organizationsService.enregistrerTiersDolibarr(
              organization.id,
              dolibarrTiersId,
            );
            organization.dolibarrTiersId = dolibarrTiersId;
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.warn(
              `ID tiers Dolibarr non enregistré sur l'organisation ${organization.id} : ${message}`,
            );
          }
        }
      } catch (err: unknown) {
        // La synchronisation Dolibarr est non-bloquante : on avertit mais on ne lève pas
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Synchronisation Dolibarr échouée pour "${nomTiers}" — le compte sera créé sans ID tiers. Erreur : ${message}`,
        );
      }
    }

    // 5. Génération du mot de passe temporaire (CSPRNG, 16 caractères, 4 classes)
    const motDePasseTemporaire = this.passwordGeneratorService.genererMotDePasse({ length: 16 });

    // 6. Hachage bcrypt ($2b$12$...)
    const passwordHash = await this.passwordHashService.hacherMotDePasse(motDePasseTemporaire);
    const codePinHash = dto.code_pin
      ? await this.passwordHashService.hacherMotDePasse(dto.code_pin.trim())
      : null;

    // 7. Création atomique de l'utilisateur + activation abonnement 1 mois si rôle éligible
    const utilisateur = await this.persisterUtilisateurAvecAbonnement({
      userData: {
        username,
        email,
        passwordHash,
        firstName: prenoms,
        lastName: dto.nom.trim(),
        phoneNumber: telephone,
        telephone: telephone ?? null,
        code_pin_hash: codePinHash,
        address: dto.adresse,
        roleId: role.id,
        organizationId: dto.id_organisation || undefined,
        agentType,
        subRole: dto.sous_role,
        dolibarrTiersId: synchronisationDolibarrAutorisee
          ? dolibarrTiersId || undefined
          : null,
        isActive: true,
        isSuspended: false,
        doitChangerMotDePasse: true,
      },
      roleName: role.name,
      authorId,
      auditDetails: {
        username,
        email,
        telephone,
        roleName: role.name,
        agentType,
        dolibarrTiersId: synchronisationDolibarrAutorisee
          ? dolibarrTiersId || undefined
          : null,
        createdBySuperAdmin: true,
      },
    });

    // 8. Rattachement des projets au compte Ministère.
    if (estInstitution && organization && dto.projet_ids !== undefined) {
      await this.projetsService.lierProjetsAOrganisation(
        organization.id,
        OrganizationType.MINISTERE,
        dto.projet_ids,
        organization.name,
      );
    }

    const lotId = dto.lot_produit_id || dto.lot_id;
    if (lotId) {
      await this.rattacherLotEtDolibarrSiResponsable(
        role.name,
        organization ?? undefined,
        `${prenoms} ${dto.nom}`.trim(),
        lotId,
      );
    }

    // Le mot de passe temporaire est retourné une seule fois — JAMAIS journalisé
    const utilisateurFinal = await this.findById(utilisateur.id);

    // Envoi des accès de première connexion pour les comptes institutionnels.
    // L'échec SMTP est non bloquant : le compte reste créé et actif.
    let emailEnvoye = false;
    let erreurEmail: string | undefined;
    if (
      role.name === RoleName.MINISTERE ||
      role.name === RoleName.RESPONSABLE_ENTREPRISE
    ) {
      const envoi = await this.envoyerAccesPremiereConnexion({
        utilisateur: utilisateurFinal,
        motDePasse: motDePasseTemporaire,
        roleName: role.name,
        organisationNom: organization?.name,
      });
      emailEnvoye = envoi.emailEnvoye;
      erreurEmail = envoi.erreurEmail;
    }

    return {
      utilisateur: utilisateurFinal,
      motDePasseTemporaire,
      emailEnvoye,
      ...(erreurEmail ? { erreurEmail } : {}),
    };
  }

  /**
   * Envoie par e-mail les identifiants de première connexion d'un compte
   * institutionnel. Toute erreur SMTP est capturée et retournée à l'appelant
   * sans remettre en cause la création du compte en base.
   */
  private async envoyerAccesPremiereConnexion(params: {
    utilisateur: User;
    motDePasse: string;
    roleName: RoleName;
    organisationNom?: string;
  }): Promise<{ emailEnvoye: boolean; erreurEmail?: string }> {
    if (!this.mailService) {
      return {
        emailEnvoye: false,
        erreurEmail: 'Service e-mail non disponible.',
      };
    }

    const { utilisateur, motDePasse, roleName, organisationNom } = params;
    const roleLabel =
      roleName === RoleName.MINISTERE
        ? 'Ministère'
        : "Responsable d'entreprise";
    const nomOrganisation =
      organisationNom?.trim() ||
      `${utilisateur.firstName} ${utilisateur.lastName}`.trim() ||
      'PHAOS TRACE';

    try {
      await this.mailService.sendInstitutionalCredentials({
        name: `${utilisateur.firstName} ${utilisateur.lastName}`.trim(),
        email: utilisateur.email,
        username: utilisateur.username,
        password: motDePasse,
        roleLabel,
        organisationNom: nomOrganisation,
        dolibarrTiersId: utilisateur.dolibarrTiersId,
      });
      await this.auditService.log({
        userId: utilisateur.id,
        action: AuditAction.PASSWORD_CHANGE,
        entity: 'User',
        entityId: utilisateur.id,
        organizationId: utilisateur.organizationId,
        details: { envoiIdentifiantsPremiereConnexion: true, emailEnvoye: true },
      });
      return { emailEnvoye: true };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `[Création compte] Envoi des identifiants impossible pour ${utilisateur.email} : ${message}`,
      );
      await this.auditService.log({
        userId: utilisateur.id,
        action: AuditAction.PASSWORD_CHANGE,
        entity: 'User',
        entityId: utilisateur.id,
        organizationId: utilisateur.organizationId,
        details: {
          envoiIdentifiantsPremiereConnexion: true,
          emailEnvoye: false,
          erreurEmail: message,
        },
      });
      return { emailEnvoye: false, erreurEmail: message };
    }
  }

  /**
   * Crée en une seule opération une entreprise (synchronisée dans le module
   * Tiers Dolibarr) et le compte de son responsable, rattaché à cette
   * entreprise. Si la création du compte échoue, l'entreprise est annulée.
   */
  async createEnterpriseWithManager(
    dto: CreateEnterpriseWithManagerDto,
    authorId: string,
  ): Promise<{
    organisation: Organization;
    utilisateur: User;
    motDePasseTemporaire: string;
    emailEnvoye: boolean;
    erreurEmail?: string;
  }> {
    const existingUsername = await this.userRepository.findOne({
      where: { username: dto.responsable.nom_utilisateur },
    });
    if (existingUsername) {
      throw new ConflictException(
        `Le nom d'utilisateur "${dto.responsable.nom_utilisateur}" est déjà utilisé.`,
      );
    }
    const existingEmail = await this.userRepository.findOne({
      where: { email: dto.responsable.email },
    });
    if (existingEmail) {
      throw new ConflictException(
        `L'adresse email "${dto.responsable.email}" est déjà utilisée.`,
      );
    }

    const role = dto.responsable.id_role
      ? await this.rolesService.findById(dto.responsable.id_role)
      : await this.rolesService.findByName(RoleName.RESPONSABLE_ENTREPRISE);
    if (!role || role.name !== RoleName.RESPONSABLE_ENTREPRISE) {
      throw new BadRequestException(
        "Le responsable d'une entreprise doit impérativement avoir le rôle RESPONSABLE_ENTREPRISE.",
      );
    }

    if (dto.type !== OrganizationType.ENTREPRISE) {
      throw new BadRequestException(
        "Une entreprise doit être créée avec le type d'organisation ENTREPRISE.",
      );
    }

    const organisationDto = {
      ...dto,
      email: dto.email ?? dto.responsable.email,
      address: dto.address ?? dto.responsable.adresse,
      responsableNom:
        dto.responsableNom ??
        `${dto.responsable.prenom} ${dto.responsable.nom}`.trim(),
      contactResponsable: dto.contactResponsable ?? dto.responsable.telephone,
      synchroniserDolibarr: true,
    };

    const organisation = await this.organizationsService.create(
      organisationDto,
      authorId,
    );

    try {
      const result = await this.createByAdmin(
        {
          nom_utilisateur: dto.responsable.nom_utilisateur,
          email: dto.responsable.email,
          prenom: dto.responsable.prenom,
          nom: dto.responsable.nom,
          telephone: dto.responsable.telephone,
          adresse: dto.responsable.adresse ?? dto.address,
          id_role: role.id,
          id_organisation: organisation.id,
          dolibarr_tiers_id: organisation.dolibarrTiersId,
        },
        authorId,
        { allowResponsableEntreprise: true },
      );

      return {
        organisation,
        utilisateur: result.utilisateur,
        motDePasseTemporaire: result.motDePasseTemporaire,
        emailEnvoye: result.emailEnvoye,
        ...(result.erreurEmail ? { erreurEmail: result.erreurEmail } : {}),
      };
    } catch (error: unknown) {
      // Compensation : on ne garde pas une entreprise orpheline de responsable.
      await this.organizationsService.deleteById(organisation.id);
      throw error;
    }
  }

  async create(
    dto: CreateUserDto,
    authorId?: string,
  ): Promise<{
    utilisateur: User;
    motDePasseTemporaire: string;
    emailEnvoye: boolean;
    erreurEmail?: string;
  }> {
    const roleDemande = dto.role
      ? dto.role
      : dto.id_role
        ? (await this.rolesService.findById(dto.id_role)).name
        : undefined;
    if (
      dto.type === 'MINISTERE' &&
      roleDemande !== undefined &&
      roleDemande !== RoleName.MINISTERE
    ) {
      throw new BadRequestException(
        "Le type MINISTERE doit être associé au rôle MINISTERE.",
      );
    }

    if (dto.type === 'MINISTERE' || roleDemande === RoleName.MINISTERE) {
      if (dto.id_organisation && dto.type !== 'MINISTERE') {
        const nomResponsable = dto.nom_responsable?.trim().split(/\s+/);
        const nomFamille = nomResponsable?.length
          ? nomResponsable.length > 1
            ? nomResponsable.pop() as string
            : nomResponsable[0]
          : dto.nom;
        const prenomsResponsable = nomResponsable?.length
          ? nomResponsable.join(' ')
          : dto.prenoms ?? dto.prenom ?? nomFamille;
        return this.createByAdmin(
          {
            nom_utilisateur: dto.nom_utilisateur,
            email: dto.email,
            prenoms: prenomsResponsable,
            nom: nomFamille,
            telephone: dto.contact ?? dto.telephone,
            adresse: dto.adresse,
            code_pin: dto.code_pin,
            sous_role: dto.sous_role,
            dolibarr_tiers_id: dto.dolibarr_tiers_id,
            role: dto.role,
            id_role: dto.id_role,
            id_organisation: dto.id_organisation,
            type_agent: dto.type_agent,
            lot_produit_id: dto.lot_produit_id,
            lot_id: dto.lot_id,
          },
          authorId || '',
        );
      }

      return this.createMinistere(
        {
          type: 'MINISTERE',
          nom: dto.nom,
          nom_responsable: dto.nom_responsable ?? dto.prenoms ?? dto.prenom ?? '',
          contact: dto.contact ?? dto.telephone ?? '',
          adresse: dto.adresse ?? '',
          email: dto.email ?? '',
          dolibarr_tiers_id: dto.dolibarr_tiers_id,
          nom_projet: dto.nom_projet,
          regions: dto.regions,
        },
        authorId || '',
      );
    }

    return this.createByAdmin(
      {
        nom_utilisateur: dto.nom_utilisateur,
        email: dto.email,
        prenoms: dto.prenoms,
        prenom: dto.prenom,
        nom: dto.nom,
        telephone: dto.telephone,
        code_pin: dto.code_pin,
        sous_role: dto.sous_role,
        dolibarr_tiers_id: dto.dolibarr_tiers_id,
        role: dto.role,
        id_role: dto.id_role,
        id_organisation: dto.id_organisation,
        type_agent: dto.type_agent,
        lot_produit_id: dto.lot_produit_id,
        lot_id: dto.lot_id,
        adresse: dto.adresse,
      },
      authorId || '',
    );
  }

  async createMinistere(
    dto: CreateMinistereDto,
    authorId: string,
  ): Promise<{
    utilisateur: User;
    motDePasseTemporaire: string;
    emailEnvoye: boolean;
    erreurEmail?: string;
  }> {
    if (dto.type !== 'MINISTERE') {
      throw new BadRequestException("Le type d'entité doit être MINISTERE.");
    }

    const nom = dto.nom.trim();
    const nomResponsable = dto.nom_responsable.trim();
    const contact = dto.contact.trim();
    const email = dto.email.trim();
    const adresse = dto.adresse.trim();
    if (!nom || !nomResponsable || !contact || !email || !adresse) {
      throw new BadRequestException(
        'Le nom du Ministère, le responsable, le contact, l’adresse et l’e-mail sont obligatoires.',
      );
    }

    const compteEmailExistant = await this.userRepository.findOne({
      where: { email },
    });
    if (compteEmailExistant) {
      throw new ConflictException(`L'adresse email "${email}" est déjà utilisée.`);
    }
    const compteTelephoneExistant = await this.userRepository.findOne({
      where: [{ telephone: contact }, { phoneNumber: contact }],
    });
    if (compteTelephoneExistant) {
      throw new ConflictException(`Le numéro de téléphone "${contact}" est déjà utilisé.`);
    }

    const partiesNom = nomResponsable.split(/\s+/);
    const nomFamille = partiesNom.length > 1
      ? partiesNom.pop() as string
      : partiesNom[0];
    const prenoms = partiesNom.length > 0 ? partiesNom.join(' ') : nomFamille;
    const codeBase = nom
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'MINISTERE';
    const organisationDto: CreateOrganizationDto = {
      name: nom,
      code: `MIN-${codeBase}-${randomUUID().slice(0, 8).toUpperCase()}`,
      type: OrganizationType.MINISTERE,
      email,
      phone: contact,
      address: adresse,
      responsableNom: nomResponsable,
      contactResponsable: contact,
      dolibarrTiersId: dto.dolibarr_tiers_id?.trim() || undefined,
      synchroniserDolibarr: false,
    };

    const organisation = await this.organizationsService.create(
      organisationDto,
      authorId,
    );

    let dolibarrTiersId = dto.dolibarr_tiers_id?.trim();
    if (!dolibarrTiersId) {
      try {
        dolibarrTiersId = await this.tiersDolibarrService.synchroniserTiers(
          nom,
          'ministere',
          {
            email,
            phone: contact,
            address: adresse,
            responsable_nom: nomResponsable,
            note_public: `PHAOS — Ministère : ${nom}; responsable : ${nomResponsable}`,
          },
        );
      } catch (error: unknown) {
        await this.organizationsService.deleteById(organisation.id);
        const message = error instanceof Error ? error.message : String(error);
        throw new BadGatewayException(
          `Synchronisation Dolibarr impossible pour le Ministère « ${nom} » : ${message}`,
        );
      }
      await this.organizationsService.enregistrerTiersDolibarr(
        organisation.id,
        dolibarrTiersId,
      );
      organisation.dolibarrTiersId = dolibarrTiersId;
    }

    try {
      return await this.createByAdmin(
        {
          role: RoleName.MINISTERE,
          nom_utilisateur: undefined,
          email,
          prenoms,
          nom: nomFamille,
          telephone: contact,
          adresse,
          dolibarr_tiers_id: dolibarrTiersId,
          id_organisation: organisation.id,
        },
        authorId,
      );
    } catch (error: unknown) {
      await this.organizationsService.deleteById(organisation.id);
      throw error;
    }
  }

  private validateRoleAndOrganizationCoherence(
    roleName: RoleName,
    organization: Organization | null,
  ) {
    switch (roleName) {
      case RoleName.SUPERADMIN:
        break;

      case RoleName.RESPONSABLE_ENTREPRISE:
        if (!organization) {
          throw new BadRequestException(
            "Un responsable d'entreprise (RESPONSABLE_ENTREPRISE) doit obligatoirement être rattaché à une organisation.",
          );
        }
        if (organization.type !== OrganizationType.ENTREPRISE) {
          throw new BadRequestException(
            `Un RESPONSABLE_ENTREPRISE ne peut être rattaché qu'à une organisation de type ENTREPRISE (actuel : ${organization.type}).`,
          );
        }
        break;

      case RoleName.RESPONSABLE_PRODUIT:
        break;

      case RoleName.AGENT_TERRAIN:
        // Le sous-type est automatiquement INTERNE ; l'organisation reste facultative.
        break;

      case RoleName.MINISTERE:
        if (!organization) {
          throw new BadRequestException(
            "Un représentant ministériel (MINISTERE) doit être rattaché à une organisation.",
          );
        }
        if (organization.type !== OrganizationType.MINISTERE) {
          throw new BadRequestException(
            `Un représentant ministériel doit appartenir à une organisation de type MINISTERE (actuel : ${organization.type}).`,
          );
        }
        break;

      default:
        break;
    }
  }

  async findAll(organizationId?: string): Promise<User[]> {
    const qb = this.userRepository.createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .leftJoinAndSelect('user.organization', 'organization')
      .leftJoinAndSelect('organization.ministryProfile', 'ministryProfile')
      .leftJoinAndSelect('organization.donorProfile', 'donorProfile')
      .orderBy('user.createdAt', 'DESC');

    if (organizationId) {
      qb.where('user.organizationId = :organizationId', { organizationId });
    }

    const utilisateurs = await qb.getMany();
    await Promise.all(
      utilisateurs.map((utilisateur) =>
        this.enrichirCompteInstitutionnel(utilisateur),
      ),
    );
    return utilisateurs;
  }

  async findById(id: string): Promise<User> {
    const where: FindOptionsWhere<User> = { id };
    const relations: FindOptionsRelations<User> = {
      role: {
        rolePermissions: {
          permission: true,
        },
      },
      organization: {
        ministryProfile: true,
        donorProfile: true,
      },
      entrepot: true,
      abonnement: true,
    };
    const user = await this.userRepository.findOne({ where, relations });
    if (!user) {
      throw new NotFoundException(`Utilisateur avec l'ID "${id}" introuvable.`);
    }
    return this.enrichirCompteInstitutionnel(user);
  }

  /**
   * Complète un compte Ministère avec les projets qu'il porte et l'union
   * des régions correspondantes. Aucun champ n'est persisté sur `users` :
   * la relation est déduite de la colonne `projets.ministere_id`.
   */
  private async enrichirCompteInstitutionnel(user: User): Promise<User> {
    const roleName = user.role?.name;
    if (!roleName || roleName !== RoleName.MINISTERE) {
      return user;
    }
    if (!user.organizationId) {
      user.projet_ids = [];
      user.regions = [];
      return user;
    }

    try {
      const projets = await this.projetsService.listerParOrganisation(
        user.organizationId,
        OrganizationType.MINISTERE,
      );
      user.projet_ids = projets.map((projet) => projet.id);
      user.regions = [
        ...new Set(projets.flatMap((projet) => projet.regions ?? [])),
      ].sort((a, b) => a.localeCompare(b, 'fr'));
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Projets du compte ${user.id} indisponibles : ${message}`,
      );
      user.projet_ids = user.projet_ids ?? [];
      user.regions = user.regions ?? [];
    }

    return user;
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { username },
      relations: {
        role: {
          rolePermissions: {
            permission: true,
          },
        },
        organization: true,
      },
    });
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
      relations: {
        role: {
          rolePermissions: {
            permission: true,
          },
        },
        organization: true,
      },
    });
  }

  async findByTelephone(telephone: string): Promise<User | null> {
    const clean = telephone.trim();
    const compact = clean.replace(/[\s\-().]/g, '');
    const candidats = new Set<string>([clean, compact]);

    if (compact.startsWith('+261') && compact.length > 4) {
      candidats.add(`0${compact.slice(4)}`);
      candidats.add(compact.slice(1));
    } else if (compact.startsWith('261') && compact.length > 3) {
      candidats.add(`0${compact.slice(3)}`);
      candidats.add(`+${compact}`);
    } else if (compact.startsWith('0') && compact.length > 1) {
      candidats.add(`+261${compact.slice(1)}`);
      candidats.add(`261${compact.slice(1)}`);
    }

    const valeurs = Array.from(candidats).filter(Boolean);
    return this.userRepository.findOne({
      where: valeurs.flatMap((v) => [{ telephone: v }, { phoneNumber: v }]),
      relations: {
        role: {
          rolePermissions: {
            permission: true,
          },
        },
        organization: true,
      },
    });
  }

  async listerRevendeurs(): Promise<User[]> {
    return this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .leftJoinAndSelect('user.organization', 'organization')
      .where('role.name = :roleName', { roleName: RoleName.REVENDEUR })
      .orWhere('user.subRole = :subRole', { subRole: 'REVENDEUR' })
      .orderBy('user.createdAt', 'DESC')
      .getMany();
  }

  /**
   * Stock détenu par chaque revendeur, calculé à partir des ventes :
   * - un produit entre dans le stock quand il est cédé au revendeur
   *   (vente à revendeur) ;
   * - il en sort (statut VENDU) dès que le revendeur enregistre une vente
   *   finale par revendeur pour ce produit (ligne vente_produits, ou QR foyer
   *   saisi = numéro de série / code QR du produit), ou si le produit porte le
   *   statut « vente finale par revendeur ».
   * Le stock diminue donc automatiquement, sans compteur à maintenir.
   *
   * `entrepriseId` restreint le détail aux produits des lots de cette
   * entreprise (vue responsable entreprise).
   */
  async stockParRevendeur(
    revendeurIds: string[],
    entrepriseId?: string,
  ): Promise<Map<string, ProduitStockRevendeur[]>> {
    const resultat = new Map<string, ProduitStockRevendeur[]>();
    if (revendeurIds.length === 0) return resultat;

    const lignes: Array<{
      revendeur_id: string;
      produit_id: string;
      numero_serie: string;
      statut_vente: string | null;
      date_cession: Date;
      date_vente_finale: Date | null;
    }> = await this.userRepository.manager.query(
      `WITH cedes AS (
         SELECT DISTINCT ON (vp.produit_id)
           v.revendeur_cree_id AS revendeur_id,
           vp.produit_id,
           p.numero_serie,
           p.statut_vente::text AS statut_vente,
           v.date_vente AS date_cession
         FROM vente_produits vp
         INNER JOIN ventes v ON v.id = vp.vente_id
         INNER JOIN produits p ON p.id = vp.produit_id
         LEFT JOIN lots_produit lp ON lp.id = p.lot_produit_id
         WHERE v.type_vente = 'VENTE_REVENDEUR'
           AND v.revendeur_cree_id = ANY($1::uuid[])
           AND ($2::uuid IS NULL OR lp.id_entreprise_ref = $2::uuid)
         ORDER BY vp.produit_id, v.date_vente DESC
       )
       SELECT c.*,
         (SELECT MAX(vf.date_vente)
            FROM ventes vf
           WHERE vf.type_vente = 'VENTE_MENAGE_REVENDEUR'
             AND vf.vendeur_agent_id = c.revendeur_id
             AND vf.date_vente >= c.date_cession
             AND (
               EXISTS (SELECT 1 FROM vente_produits vpf
                        WHERE vpf.vente_id = vf.id AND vpf.produit_id = c.produit_id)
               OR TRIM(vf.qr_code_foyer) = c.numero_serie
               OR EXISTS (SELECT 1 FROM codes_qr cq
                           WHERE cq.produit_id = c.produit_id
                             AND cq.code = TRIM(vf.qr_code_foyer))
             )
         ) AS date_vente_finale
       FROM cedes c
       ORDER BY c.date_cession DESC, c.numero_serie`,
      [revendeurIds, entrepriseId ?? null],
    );

    for (const ligne of lignes) {
      const vendu =
        Boolean(ligne.date_vente_finale) ||
        ligne.statut_vente === StatutVenteProduit.VENTE_FINALE_PAR_REVENDEUR;
      const liste = resultat.get(ligne.revendeur_id) ?? [];
      liste.push({
        produit_id: ligne.produit_id,
        numero_serie: ligne.numero_serie,
        statut: vendu ? 'VENDU' : 'EN_STOCK_CHEZ_REVENDEUR',
        date_cession: ligne.date_cession,
        date_vente_finale: ligne.date_vente_finale,
      });
      resultat.set(ligne.revendeur_id, liste);
    }
    return resultat;
  }

  async modifierRevendeur(
    id: string,
    dto: UpdateRevendeurDto,
    authorId?: string,
  ): Promise<User> {
    const user = await this.findById(id);
    if (
      user.role.name !== RoleName.REVENDEUR &&
      user.subRole !== 'REVENDEUR'
    ) {
      throw new NotFoundException(`Revendeur avec l'identifiant "${id}" introuvable.`);
    }

    return this.update(
      id,
      {
        nom: dto.nom,
        prenoms: dto.prenoms,
        email: dto.email,
        telephone: dto.telephone,
        contact: dto.contact,
        adresse: dto.adresse,
        code_pin: dto.code_pin,
      },
      authorId,
    );
  }

  async update(id: string, dto: UpdateUserDto, authorId?: string): Promise<User> {
    const user = await this.findById(id);
    const ancienRoleId = user.roleId;
    const ancienRole = user.role.name;

    const email = dto.email?.trim();
    if (email !== undefined && email !== user.email) {
      const existingEmail = await this.userRepository.findOne({
        where: { email },
      });
      if (existingEmail) {
        throw new ConflictException(`L'email "${email}" est déjà utilisé.`);
      }
      user.email = email;
    }

    let roleName = user.role.name;
    if (dto.id_role && dto.id_role !== user.roleId) {
      const newRole = await this.rolesService.findById(dto.id_role);
      user.roleId = dto.id_role;
      user.role = newRole;
      roleName = newRole.name;
    }

    const estRevendeur =
      roleName === RoleName.REVENDEUR || user.subRole === 'REVENDEUR';
    const telephone = dto.telephone ?? dto.contact;
    if (telephone !== undefined) {
      const numero = telephone.trim();
      if (numero) {
        const existingTelephone = await this.userRepository.findOne({
          where: [{ telephone: numero }, { phoneNumber: numero }],
        });
        if (existingTelephone && existingTelephone.id !== user.id) {
          throw new ConflictException(`Le numéro de téléphone "${numero}" est déjà utilisé.`);
        }
      }
      user.telephone = numero || null;
      user.phoneNumber = numero || undefined;
    }

    if (roleName === RoleName.MINISTERE) {
      if (dto.nom_responsable !== undefined) {
        const nomResponsable = dto.nom_responsable.trim().split(/\s+/);
        user.lastName = nomResponsable.pop() || '';
        user.firstName = nomResponsable.join(' ') || user.lastName;
      }
    } else {
      if (dto.nom !== undefined) user.lastName = dto.nom;
      if (dto.prenoms !== undefined) user.firstName = dto.prenoms;
      else if (dto.prenom !== undefined) user.firstName = dto.prenom;
    }

    if (dto.adresse !== undefined) user.address = dto.adresse;

    if (
      dto.code_pin !== undefined &&
      roleName !== RoleName.AGENT_TERRAIN &&
      roleName !== RoleName.RESPONSABLE_PRODUIT &&
      !estRevendeur
    ) {
      throw new BadRequestException(
        'La réinitialisation du code PIN est réservée aux Agents terrain, Responsables produit et Revendeurs.',
      );
    }
    if (dto.code_pin !== undefined) {
      const codePin = dto.code_pin.trim();
      if (
        ((roleName === RoleName.AGENT_TERRAIN ||
          roleName === RoleName.RESPONSABLE_PRODUIT) &&
          !/^\d{4}$/.test(codePin)) ||
        (estRevendeur && !/^\d{6}$/.test(codePin))
      ) {
        throw new BadRequestException(
          estRevendeur
            ? 'Le code PIN du Revendeur doit contenir exactement 6 chiffres.'
            : 'Le code PIN doit contenir exactement 4 chiffres.',
        );
      }
      user.code_pin_hash = await this.passwordHashService.hacherMotDePasse(
        codePin,
      );
    }

    if (
      dto.id_entrepot !== undefined &&
      roleName !== RoleName.RESPONSABLE_PRODUIT
    ) {
      throw new BadRequestException(
        "Seul un RESPONSABLE_PRODUIT peut être rattaché à un entrepôt.",
      );
    }
    if (dto.id_entrepot !== undefined) {
      if (dto.id_entrepot === null) {
        user.entrepotId = null;
      } else {
        const entrepot = await this.dataSource.getRepository(Entrepot).findOne({
          where: { id: dto.id_entrepot },
        });
        if (!entrepot) {
          throw new NotFoundException(
            `Entrepôt avec l'identifiant "${dto.id_entrepot}" introuvable.`,
          );
        }
        user.entrepotId = entrepot.id;
      }
    }

    if (dto.sous_role !== undefined) {
      user.subRole = dto.sous_role;
    }

    if (roleName === RoleName.AGENT_TERRAIN) {
      user.dolibarrTiersId = null;
    } else if (
      dto.dolibarr_tiers_id !== undefined &&
      roleName !== RoleName.MINISTERE &&
      roleName !== RoleName.RESPONSABLE_ENTREPRISE
    ) {
      throw new BadRequestException(
        'Un ID tiers Dolibarr ne peut être modifié que pour un Ministère ou une Entreprise.',
      );
    } else if (dto.dolibarr_tiers_id !== undefined) {
      user.dolibarrTiersId = dto.dolibarr_tiers_id;
    }

    if (dto.id_organisation !== undefined) {
      user.organizationId = dto.id_organisation ?? undefined;
    }

    if (dto.type_agent !== undefined) {
      user.agentType = dto.type_agent;
    }

    // Validation de cohérence si organisation ou rôle a changé
    if (
      dto.id_role ||
      dto.id_organisation !== undefined ||
      dto.type_agent !== undefined
    ) {
      let org: Organization | null = null;
      if (user.organizationId) {
        org = await this.organizationsService.findById(user.organizationId);
      }
      this.validateRoleAndOrganizationCoherence(roleName, org);
    }

    if (
      (roleName === RoleName.MINISTERE ||
        roleName === RoleName.RESPONSABLE_ENTREPRISE) &&
      user.organizationId
    ) {
      const organisation = await this.organizationsService.findById(
        user.organizationId,
      );
      const modificationOrganisation: UpdateOrganizationDto = {};
      if (roleName === RoleName.MINISTERE && dto.nom !== undefined) {
        modificationOrganisation.name = dto.nom;
      }
      if (roleName === RoleName.MINISTERE && dto.email !== undefined) {
        modificationOrganisation.email = dto.email;
      }
      if (dto.adresse !== undefined) {
        modificationOrganisation.address = dto.adresse;
      }
      if (telephone !== undefined) {
        modificationOrganisation.phone = telephone;
        modificationOrganisation.contactResponsable = telephone;
      }
      if (
        roleName === RoleName.MINISTERE &&
        dto.nom_responsable !== undefined
      ) {
        modificationOrganisation.responsableNom = dto.nom_responsable;
      } else if (roleName === RoleName.RESPONSABLE_ENTREPRISE) {
        modificationOrganisation.responsableNom =
          `${user.firstName} ${user.lastName}`.trim();
      }
      if (dto.dolibarr_tiers_id !== undefined) {
        modificationOrganisation.dolibarrTiersId = dto.dolibarr_tiers_id;
      }
      if (Object.keys(modificationOrganisation).length > 0) {
        await this.organizationsService.update(
          organisation.id,
          modificationOrganisation,
          authorId,
        );
      }
    }

    if (dto.est_actif !== undefined) {
      user.isActive = dto.est_actif;
      await this.auditService.log({
        userId: authorId,
        action: AuditAction.USER_STATUS_CHANGE,
        entity: 'User',
        entityId: user.id,
        organizationId: user.organizationId,
        details: { isActive: dto.est_actif },
      });
    }

    if (dto.est_suspendu !== undefined) {
      user.isSuspended = dto.est_suspendu;
      await this.auditService.log({
        userId: authorId,
        action: AuditAction.USER_STATUS_CHANGE,
        entity: 'User',
        entityId: user.id,
        organizationId: user.organizationId,
        details: { isSuspended: dto.est_suspendu },
      });
    }

    // Validation anticipée des projets institutionnels avant toute écriture.
    if (
      dto.projet_ids !== undefined &&
      roleName === RoleName.MINISTERE
    ) {
      await this.projetsService.verifierProjetsExistants(dto.projet_ids);
    }

    await this.userRepository.save(user);

    // Nouveau code PIN : toutes les sessions (web et mobile) sont fermées, le
    // compte doit se reconnecter avec ce code.
    const codePinModifie = dto.code_pin !== undefined;
    if (codePinModifie) {
      await this.dataSource
        .getRepository(UserSession)
        .update({ userId: user.id, isRevoked: false }, { isRevoked: true });
    }

    if (dto.id_role && ancienRoleId !== dto.id_role) {
      await this.auditService.log({
        userId: authorId,
        action: AuditAction.ROLE_ASSIGN,
        entity: 'User',
        entityId: user.id,
        organizationId: user.organizationId,
        details: { oldRoleId: ancienRoleId, newRoleId: dto.id_role, oldRole: ancienRole, roleName },
      });
    }

    // Mise à jour de la liste des projets portés par un compte institutionnel.
    if (
      dto.projet_ids !== undefined &&
      user.organizationId &&
      roleName === RoleName.MINISTERE
    ) {
      const organisation = await this.organizationsService.findById(
        user.organizationId,
      );
      await this.projetsService.lierProjetsAOrganisation(
        organisation.id,
        OrganizationType.MINISTERE,
        dto.projet_ids,
        organisation.name,
      );
    }

    await this.auditService.log({
      userId: authorId,
      action: AuditAction.USER_UPDATE,
      entity: 'User',
      entityId: user.id,
      organizationId: user.organizationId,
      details: {
        ...dto,
        ...(dto.code_pin !== undefined
          ? { code_pin: '[REDACTED]', sessions_revoquees: true }
          : {}),
      },
    });

    return this.findById(id);
  }

  async updatePassword(
    userId: string,
    newPasswordHash: string,
    doitChangerMotDePasse = false,
  ): Promise<void> {
    await this.userRepository.update(userId, {
      passwordHash: newPasswordHash,
      doitChangerMotDePasse,
    });
  }

  /**
   * Changement de mot de passe depuis la section Profil.
   * Vérifie l'ancien mot de passe, hache le nouveau et positionne
   * `doit_changer_mot_de_passe` à `false`.
   */
  async changerMotDePasseProfil(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.findById(userId);
    const ancienValide = await this.passwordHasher.compare(
      user.passwordHash,
      dto.oldPassword,
    );
    if (!ancienValide) {
      throw new BadRequestException('Le mot de passe actuel est incorrect.');
    }

    const nouveauHash = await this.passwordHasher.hash(dto.newPassword);
    await this.updatePassword(userId, nouveauHash, false);

    await this.auditService.log({
      userId,
      action: AuditAction.PASSWORD_CHANGE,
      entity: 'User',
      entityId: userId,
      organizationId: user.organizationId,
      details: { depuisProfil: true },
    });

    return { message: 'Mot de passe modifié avec succès. Veuillez vous reconnecter.' };
  }

  /**
   * Modification de son propre profil (prénom, nom, email, téléphone).
   * L'email et le téléphone servent d'identifiants de connexion : les changer
   * exige le mot de passe actuel. Chaque modification est tracée (audit) et
   * signalée aux superadmins (événement `utilisateur.profil_modifie`).
   */
  async modifierMonProfil(userId: string, dto: UpdateMonProfilDto) {
    const user = await this.findById(userId);
    const nettoyer = (valeur?: string) =>
      valeur === undefined ? undefined : valeur.trim().replace(/\s+/g, ' ');

    const prenom = nettoyer(dto.prenom);
    const nom = nettoyer(dto.nom);
    const email = nettoyer(dto.email)?.toLowerCase();
    if (prenom !== undefined && !prenom) {
      throw new BadRequestException('Le prénom est obligatoire.');
    }
    if (nom !== undefined && !nom) {
      throw new BadRequestException('Le nom est obligatoire.');
    }
    if (email !== undefined && !email) {
      throw new BadRequestException('L’adresse email est obligatoire.');
    }

    let telephone: string | null | undefined;
    if (dto.telephone !== undefined) {
      const normalise = normaliserTelephoneMadagascar(dto.telephone);
      if (!normalise.vide && !normalise.valide) {
        throw new BadRequestException(
          'Numéro de téléphone invalide (format attendu : 03X XX XXX XX).',
        );
      }
      telephone = normalise.valeur;
    }

    const telephoneActuel = user.telephone ?? user.phoneNumber ?? null;
    const changements: Array<{ champ: string; avant: string; apres: string }> =
      [];
    const noter = (
      champ: string,
      avant: string | null | undefined,
      apres: string | null | undefined,
    ) => {
      if (apres === undefined || (avant ?? '') === (apres ?? '')) return false;
      changements.push({ champ, avant: avant ?? '', apres: apres ?? '' });
      return true;
    };
    const prenomChange = noter('Prénom', user.firstName, prenom);
    const nomChange = noter('Nom', user.lastName, nom);
    const emailChange = noter('Email', user.email, email);
    const telephoneChange = noter('Téléphone', telephoneActuel, telephone);

    if (changements.length === 0) {
      return { message: 'Aucune modification à enregistrer.', changements };
    }

    if (emailChange || telephoneChange) {
      if (!dto.mot_de_passe_actuel) {
        throw new BadRequestException(
          'Saisissez votre mot de passe actuel pour modifier votre email ou votre téléphone.',
        );
      }
      const valide = await this.passwordHasher.compare(
        user.passwordHash,
        dto.mot_de_passe_actuel,
      );
      if (!valide) {
        throw new BadRequestException('Le mot de passe actuel est incorrect.');
      }
    }

    if (emailChange && email) {
      const existant = await this.userRepository.findOne({
        where: { email },
        withDeleted: true,
      });
      if (existant && existant.id !== user.id) {
        throw new ConflictException(
          `L’adresse email "${email}" est déjà utilisée.`,
        );
      }
    }
    if (telephoneChange && telephone) {
      const existant = await this.userRepository.findOne({
        where: [{ telephone }, { phoneNumber: telephone }],
        withDeleted: true,
      });
      if (existant && existant.id !== user.id) {
        throw new ConflictException(
          `Le numéro de téléphone "${telephone}" est déjà utilisé.`,
        );
      }
    }

    const miseAJour: Partial<User> = {};
    if (prenomChange && prenom) miseAJour.firstName = prenom;
    if (nomChange && nom) miseAJour.lastName = nom;
    if (emailChange && email) miseAJour.email = email;
    if (telephoneChange) {
      miseAJour.telephone = telephone ?? null;
      miseAJour.phoneNumber = telephone ?? undefined;
    }
    await this.userRepository.update(user.id, miseAJour);

    await this.auditService.log({
      userId,
      action: AuditAction.USER_UPDATE,
      entity: 'User',
      entityId: userId,
      organizationId: user.organizationId,
      details: { depuisProfil: true, changements },
    });

    const prenomFinal = miseAJour.firstName ?? user.firstName;
    const nomFinal = miseAJour.lastName ?? user.lastName;
    this.eventEmitter.emit('utilisateur.profil_modifie', {
      utilisateur_id: user.id,
      nom_complet: [prenomFinal, nomFinal === prenomFinal ? '' : nomFinal]
        .filter(Boolean)
        .join(' '),
      email: miseAJour.email ?? user.email,
      role: user.role?.label ?? user.role?.name ?? null,
      organisation: user.organization?.name ?? null,
      changements,
    });

    return {
      message: 'Profil mis à jour.',
      changements,
      profil: {
        prenom: prenomFinal,
        nom: nomFinal,
        email: miseAJour.email ?? user.email,
        telephone: telephoneChange ? (telephone ?? null) : telephoneActuel,
      },
    };
  }

  async updateLastLogin(userId: string): Promise<void> {
    await this.userRepository.update(userId, { lastLoginAt: new Date() });
  }

  async delete(id: string, authorId?: string): Promise<void> {
    if (authorId && id === authorId) {
      throw new BadRequestException(
        'Vous ne pouvez pas supprimer votre propre compte.',
      );
    }

    const user = await this.findById(id);
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(UserSession).update(
        { userId: id, isRevoked: false },
        { isRevoked: true },
      );
      const deletion = await manager.getRepository(User).softDelete(id);
      if (!deletion.affected) {
        throw new NotFoundException(
          `Utilisateur avec l'ID "${id}" introuvable.`,
        );
      }
    });

    await this.auditService.log({
      userId: authorId,
      action: 'USER_DELETE',
      entity: 'User',
      entityId: id,
      organizationId: user.organizationId,
      details: { username: user.username, email: user.email },
    });
  }

  /**
   * Tâche 2.2C — Génère un nouveau mot de passe temporaire pour chaque compte
   * Ministère, persiste le hash en base (sans altérer dolibarrTiersId),
   * active l'utilisateur et l'abonnement si nécessaire, puis déclenche l'envoi
   * d'e-mail via MailService sans interrompre le lot en cas d'échec unitaire.
   */
  async genererMotsDePasseInstitutionnelsEnMasse(
    options?: { type?: 'ALL' | 'MINISTERE'; userIds?: string[] },
    authorId?: string,
  ) {
    const rolesCibles: RoleName[] = [RoleName.MINISTERE];

    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .leftJoinAndSelect('user.organization', 'organization')
      .leftJoinAndSelect('user.abonnement', 'abonnement')
      .where('role.name IN (:...roles)', { roles: rolesCibles });

    if (options?.userIds && options.userIds.length > 0) {
      qb.andWhere('user.id IN (:...userIds)', { userIds: options.userIds });
    }

    const utilisateurs = await qb.orderBy('user.createdAt', 'DESC').getMany();

    const resultats: {
      id_utilisateur: string;
      id_organisation: string | null;
      nom_organisation: string;
      type: 'MINISTERE';
      email: string;
      nom_utilisateur: string;
      mot_de_passe_genere: string;
      dolibarr_tiers_id: string | null;
      email_envoye: boolean;
      erreur_email?: string;
    }[] = [];

    let succesEnvoiEmail = 0;
    let echecsEnvoiEmail = 0;

    for (const user of utilisateurs) {
      const motDePasseClair = this.passwordGeneratorService.generate();
      const motDePasseHash = await this.passwordHasher.hash(motDePasseClair);

      // Mise à jour ciblée : ne touche jamais à dolibarrTiersId
      await this.userRepository.update(user.id, {
        passwordHash: motDePasseHash,
        isActive: true,
        doitChangerMotDePasse: true,
      });

      if (!user.abonnement && this.abonnementsService.estRoleEligible(user.role.name)) {
        try {
          await this.abonnementsService.activerAbonnementInitial(user.id, {
            dateDebut: new Date(),
          });
        } catch (err) {
          this.logger.warn(
            `Activation abonnement ignorée pour ${user.email} : ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      const roleLabel = 'Ministère';
      const nomOrganisation = user.organization?.name || `${user.firstName} ${user.lastName}`.trim();
      const dolibarrTiersId = user.dolibarrTiersId || user.organization?.dolibarrTiersId || null;

      let emailEnvoye = false;
      let erreurEmail: string | undefined;

      if (!this.mailService) {
        erreurEmail = 'Service mail non disponible.';
        echecsEnvoiEmail++;
      } else {
        try {
          await this.mailService.sendInstitutionalCredentials({
            name: `${user.firstName} ${user.lastName}`.trim() || nomOrganisation,
            email: user.email,
            username: user.username,
            password: motDePasseClair,
            roleLabel,
            organisationNom: nomOrganisation,
            dolibarrTiersId,
          });
          emailEnvoye = true;
          succesEnvoiEmail++;
        } catch (err) {
          erreurEmail = err instanceof Error ? err.message : 'Échec d’envoi SMTP';
          echecsEnvoiEmail++;
          this.logger.warn(
            `[Génération masse] Échec e-mail pour ${user.email} : ${erreurEmail}`,
          );
        }
      }

      await this.auditService.log({
        userId: authorId,
        action: AuditAction.PASSWORD_CHANGE,
        entity: 'User',
        entityId: user.id,
        organizationId: user.organizationId,
        details: {
          bulkGeneration: true,
          emailEnvoye,
          ...(erreurEmail ? { erreurEmail } : {}),
        },
      });

      resultats.push({
        id_utilisateur: user.id,
        id_organisation: user.organizationId ?? null,
        nom_organisation: nomOrganisation,
        type: 'MINISTERE',
        email: user.email,
        nom_utilisateur: user.username,
        mot_de_passe_genere: motDePasseClair,
        dolibarr_tiers_id: dolibarrTiersId,
        email_envoye: emailEnvoye,
        ...(erreurEmail ? { erreur_email: erreurEmail } : {}),
      });
    }

    return {
      total: utilisateurs.length,
      succes_generation: resultats.length,
      succes_envoi_email: succesEnvoiEmail,
      echecs_envoi_email: echecsEnvoiEmail,
      resultats,
    };
  }

  /**
   * Tâche 2.5 — Supprime les comptes et organisations institutionnels importés
   * (avec abonnements, sessions et détachement des projets) dans une transaction TypeORM.
   */
  async supprimerComptesInstitutionnelsImportes(): Promise<{
    organisations_supprimees: number;
    utilisateurs_supprimes: number;
  }> {
    return this.dataSource.transaction(async (manager) => {
      const orgRepo = manager.getRepository(Organization);
      const userRepo = manager.getRepository(User);
      const projetRepo = manager.getRepository(Projet);

      const orgs = await orgRepo.find({
        where: { type: In([OrganizationType.MINISTERE, OrganizationType.BAILLEUR]) },
      });
      const orgIds = orgs.map((o) => o.id);

      if (orgIds.length > 0) {
        await projetRepo
          .createQueryBuilder()
          .update(Projet)
          .set({ ministere_id: null, nom_ministere: null })
          .where('ministere_id IN (:...ids)', { ids: orgIds })
          .execute();
        await projetRepo
          .createQueryBuilder()
          .update(Projet)
          .set({ bailleur_id: null, nom_bailleur: null })
          .where('bailleur_id IN (:...ids)', { ids: orgIds })
          .execute();
      }

      const users = await userRepo
        .createQueryBuilder('user')
        .leftJoin('user.role', 'role')
        .where('role.name IN (:...roles)', { roles: [RoleName.MINISTERE] })
        .orWhere(orgIds.length > 0 ? 'user.organizationId IN (:...orgIds)' : '1 = 0', { orgIds })
        .getMany();
      const userIds = users.map((u) => u.id);

      if (userIds.length > 0) {
        await manager.getRepository(Abonnement).delete({ utilisateur_id: In(userIds) });
        await manager.getRepository(UserSession).delete({ userId: In(userIds) });
        await manager
          .getRepository(AuditLog)
          .createQueryBuilder()
          .update(AuditLog)
          .set({ userId: () => 'NULL' })
          .where('userId IN (:...userIds)', { userIds })
          .execute();
        await userRepo.delete({ id: In(userIds) });
      }

      if (orgIds.length > 0) {
        await manager.getRepository(MinistryProfile).delete({ organizationId: In(orgIds) });
        await manager.getRepository(DonorProfile).delete({ organizationId: In(orgIds) });
        await orgRepo.delete({ id: In(orgIds) });
      }

      return {
        organisations_supprimees: orgIds.length,
        utilisateurs_supprimes: userIds.length,
      };
    });
  }
}
