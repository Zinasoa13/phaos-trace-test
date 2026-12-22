import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import { AuditAction } from '../../common/enums';
import { normaliserTelephoneMadagascar } from '../../common/utils/telephone-madagascar';
import { Abonnement } from '../abonnements/entities/abonnement.entity';
import { AuditService } from '../audit/audit.service';
import { TiersDolibarrService } from '../dolibarr/application/tiers-dolibarr.service';
import { User } from '../identity/users/entities/user.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { Projet } from '../projets/entities/projet.entity';
import {
  ClientsAnomaliesService,
  TYPES_CLIENTS_IMPORTES,
  valeursClient,
} from './clients-anomalies.service';
import { UpdateClientInstitutionnelDto } from './dto/update-client-institutionnel.dto';

const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Code PostgreSQL d'une contrainte de clé étrangère violée. */
const PG_CLE_ETRANGERE = '23503';
/** Code PostgreSQL d'une contrainte d'unicité violée. */
const PG_UNICITE = '23505';

/**
 * Valeur à enregistrer pour une colonne facultative : `null` efface la
 * colonne (TypeORM ignorerait `undefined` et garderait l'ancienne valeur).
 */
const effacable = (valeur: string | null | undefined): string =>
  (valeur ?? null) as unknown as string;

/** Issue de la répercussion d'une modification / suppression dans Dolibarr. */
export interface ResultatDolibarr {
  statut:
    | 'MIS_A_JOUR'
    | 'CREE'
    | 'SUPPRIME'
    | 'CLOS'
    | 'SANS_TIERS'
    | 'NON_CONFIGURE'
    | 'ECHEC';
  tiers_id?: string | null;
  erreur?: string;
}

const messageErreur = (erreur: unknown) =>
  erreur instanceof Error ? erreur.message : String(erreur);

/**
 * Modification et suppression, ligne par ligne, des clients ministère
 * importés (organisation + compte(s) utilisateur rattaché(s)). Superadmin.
 *
 * Chaque changement est répercuté sur le tiers Dolibarr du ministère. Un
 * échec Dolibarr n'annule pas l'opération PHAOS : il est renvoyé dans
 * `dolibarr` pour être affiché (même règle que l'import).
 */
@Injectable()
export class ClientsInstitutionnelsService {
  constructor(
    @InjectRepository(Organization)
    private readonly organisationRepository: Repository<Organization>,
    @InjectRepository(Projet)
    private readonly projetRepository: Repository<Projet>,
    private readonly dataSource: DataSource,
    private readonly anomaliesService: ClientsAnomaliesService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly tiersDolibarrService?: TiersDolibarrService,
  ) {}

  private readonly logger = new Logger(ClientsInstitutionnelsService.name);

  /**
   * Aligne le tiers Dolibarr sur les données du client : mise à jour du tiers
   * lié, ou création / rattachement par nom s'il n'en a pas encore.
   */
  private async synchroniserDolibarr(
    org: Organization,
  ): Promise<ResultatDolibarr> {
    if (!this.tiersDolibarrService) return { statut: 'NON_CONFIGURE' };
    const v = valeursClient(org);
    // Les champs vidés sont envoyés vides pour être effacés dans Dolibarr.
    const coordonnees = {
      phone: v.contact ?? '',
      email: v.email ?? '',
      address: v.adresse ?? '',
      responsable_nom: v.nom_responsable ?? '',
      note_public: v.nom_responsable
        ? `Responsable : ${v.nom_responsable}`
        : '',
      array_options: { options_responsable_nom: v.nom_responsable ?? '' },
    };
    try {
      if (org.dolibarrTiersId) {
        await this.tiersDolibarrService.modifierTiers(org.dolibarrTiersId, {
          name: org.name,
          ...coordonnees,
        });
        return { statut: 'MIS_A_JOUR', tiers_id: org.dolibarrTiersId };
      }
      const tiersId = await this.tiersDolibarrService.synchroniserTiers(
        org.name,
        'ministere',
        coordonnees,
      );
      await this.dataSource.transaction(async (manager) => {
        await manager
          .getRepository(Organization)
          .update(org.id, { dolibarrTiersId: tiersId });
        await manager
          .getRepository(User)
          .update({ organizationId: org.id }, { dolibarrTiersId: tiersId });
      });
      return { statut: 'CREE', tiers_id: tiersId };
    } catch (erreur) {
      const message = messageErreur(erreur);
      this.logger.warn(
        `[Clients ministère] Dolibarr non mis à jour pour « ${org.name} » : ${message}`,
      );
      return {
        statut: 'ECHEC',
        tiers_id: org.dolibarrTiersId ?? null,
        erreur: message,
      };
    }
  }

  /**
   * Retire le tiers Dolibarr d'un client supprimé, sauf s'il sert encore à
   * une autre organisation (tiers partagé).
   */
  private async retirerTiersDolibarr(
    tiersId?: string | null,
  ): Promise<ResultatDolibarr> {
    if (!tiersId) return { statut: 'SANS_TIERS' };
    if (!this.tiersDolibarrService)
      return { statut: 'NON_CONFIGURE', tiers_id: tiersId };
    const partage = await this.organisationRepository.count({
      where: { dolibarrTiersId: tiersId },
      withDeleted: true,
    });
    if (partage > 0) {
      return {
        statut: 'ECHEC',
        tiers_id: tiersId,
        erreur: 'Tiers conservé : il est encore lié à une autre organisation.',
      };
    }
    try {
      const statut =
        await this.tiersDolibarrService.supprimerOuCloreTiers(tiersId);
      return { statut, tiers_id: tiersId };
    } catch (erreur) {
      const message = messageErreur(erreur);
      this.logger.warn(
        `[Clients ministère] Tiers Dolibarr ${tiersId} non retiré : ${message}`,
      );
      return { statut: 'ECHEC', tiers_id: tiersId, erreur: message };
    }
  }

  private async trouver(id: string): Promise<Organization> {
    const org = await this.organisationRepository.findOne({
      where: { id, type: In(TYPES_CLIENTS_IMPORTES) },
      relations: { users: true },
    });
    if (!org) throw new NotFoundException('Client ministère introuvable.');
    return org;
  }

  async modifier(
    id: string,
    dto: UpdateClientInstitutionnelDto,
    utilisateurId: string,
  ) {
    const org = await this.trouver(id);
    const avant = valeursClient(org);
    const utilisateurs = org.users ?? [];
    const utilisateursModifies = new Set<User>();

    if (dto.nom !== undefined) {
      if (!dto.nom) {
        throw new BadRequestException(
          "Le nom de l'organisation est obligatoire.",
        );
      }
      const homonyme = await this.organisationRepository.findOne({
        where: { name: dto.nom, id: Not(id) },
        withDeleted: true,
      });
      if (homonyme) {
        throw new ConflictException(
          `Une organisation « ${dto.nom} » existe déjà.`,
        );
      }
      org.name = dto.nom;
    }

    if (dto.nom_responsable !== undefined) {
      org.responsableNom = effacable(dto.nom_responsable);
    }

    if (dto.contact !== undefined) {
      const telephone = normaliserTelephoneMadagascar(dto.contact);
      if (!telephone.vide && !telephone.valide) {
        throw new BadRequestException(
          `Contact « ${dto.contact} » invalide : format attendu 03X XX XXX XX (ou fixe 020 XX XXX XX).`,
        );
      }
      org.phone = effacable(telephone.valeur);
      org.contactResponsable = effacable(telephone.valeur);
      // Le contact de la liste se rabat sur les comptes : on les aligne.
      for (const u of utilisateurs) {
        u.phoneNumber = effacable(telephone.valeur);
        utilisateursModifies.add(u);
      }
    }

    if (dto.adresse !== undefined) {
      org.address = effacable(dto.adresse);
      for (const u of utilisateurs) {
        u.address = effacable(dto.adresse);
        utilisateursModifies.add(u);
      }
    }

    if (dto.email !== undefined) {
      const email = dto.email?.toLowerCase() ?? null;
      if (email && !FORMAT_EMAIL.test(email)) {
        throw new BadRequestException(
          `Adresse email « ${dto.email} » invalide.`,
        );
      }
      // Le compte de connexion suit l'email du client : celui qui portait
      // l'ancien email, ou le compte unique de l'organisation.
      const ancien = org.email?.toLowerCase();
      const compte =
        utilisateurs.find((u) => u.email?.toLowerCase() === ancien) ??
        (utilisateurs.length === 1 ? utilisateurs[0] : undefined);
      if (!email && compte) {
        throw new BadRequestException(
          "L'email est l'identifiant de connexion du compte ministère : il ne peut pas être vidé.",
        );
      }
      if (email && compte && compte.email.toLowerCase() !== email) {
        const doublon = await this.dataSource.getRepository(User).findOne({
          where: { email, id: Not(compte.id) },
          withDeleted: true,
        });
        if (doublon) {
          throw new ConflictException(
            `Un compte utilisateur utilise déjà l'email « ${email} ».`,
          );
        }
        compte.email = email;
        utilisateursModifies.add(compte);
      }
      org.email = effacable(email);
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(Organization).save(org);
        if (utilisateursModifies.size) {
          await manager.getRepository(User).save([...utilisateursModifies]);
        }
        if (dto.nom !== undefined) {
          // Libellé dénormalisé sur les projets du ministère.
          await manager
            .getRepository(Projet)
            .update({ ministere_id: id }, { nom_ministere: org.name });
        }
      });
    } catch (erreur) {
      if ((erreur as { code?: string }).code === PG_UNICITE) {
        throw new ConflictException('Ce nom ou cet email est déjà utilisé.');
      }
      throw erreur;
    }

    await this.anomaliesService.synchroniser([id]);

    const orgApres = await this.trouver(id);
    const apres = valeursClient(orgApres);
    const modifications: Record<string, { avant: unknown; apres: unknown }> =
      {};
    for (const cle of Object.keys(apres) as Array<keyof typeof apres>) {
      if (avant[cle] !== apres[cle])
        modifications[cle] = { avant: avant[cle], apres: apres[cle] };
    }
    await this.auditService.log({
      userId: utilisateurId,
      action: AuditAction.ORGANIZATION_UPDATE,
      entity: 'Organization',
      entityId: id,
      details: {
        section: 'CLIENTS_MINISTERE',
        operation: 'MODIFICATION',
        modifications,
      },
    });

    // Dolibarr : si quelque chose a changé, ou pour rattraper un tiers jamais créé.
    const dolibarr =
      Object.keys(modifications).length > 0 || !orgApres.dolibarrTiersId
        ? await this.synchroniserDolibarr(orgApres)
        : { statut: 'MIS_A_JOUR' as const, tiers_id: orgApres.dolibarrTiersId };
    return { id, ...apres, dolibarr };
  }

  /**
   * Supprime un client ministère et ses comptes. Refusée si un projet lui est
   * rattaché ou si un de ses comptes a déjà un historique (traçabilité).
   */
  async supprimer(id: string, utilisateurId: string) {
    const org = await this.trouver(id);
    const projets = await this.projetRepository.count({
      where: { ministere_id: id },
    });
    if (projets > 0) {
      throw new ConflictException(
        `Suppression impossible : ${projets} projet(s) sont rattachés à ce ministère. Corrigez plutôt ses données avec « Modifier ».`,
      );
    }

    const comptes = await this.dataSource.getRepository(User).find({
      where: { organizationId: id },
      withDeleted: true,
      select: { id: true, email: true },
    });
    const idsComptes = comptes.map((u) => u.id);

    try {
      await this.dataSource.transaction(async (manager) => {
        if (idsComptes.length) {
          await manager
            .getRepository(Abonnement)
            .delete({ utilisateur_id: In(idsComptes) });
          // Sessions, notifications et jetons suivent en cascade ; le journal
          // d'audit garde ses lignes (utilisateur mis à NULL).
          await manager.getRepository(User).delete({ id: In(idsComptes) });
        }
        // Profils ministère et rattachements suivent en cascade.
        await manager.getRepository(Organization).delete({ id });
      });
    } catch (erreur) {
      if ((erreur as { code?: string }).code === PG_CLE_ETRANGERE) {
        throw new ConflictException(
          'Suppression impossible : un compte de ce ministère a déjà un historique (ventes, SAV…). Corrigez plutôt ses données avec « Modifier ».',
        );
      }
      throw erreur;
    }

    await this.anomaliesService.synchroniser([id]);
    const dolibarr = await this.retirerTiersDolibarr(org.dolibarrTiersId);
    await this.auditService.log({
      userId: utilisateurId,
      action: AuditAction.ORGANIZATION_UPDATE,
      entity: 'Organization',
      entityId: id,
      details: {
        section: 'CLIENTS_MINISTERE',
        operation: 'SUPPRESSION',
        nom: org.name,
        comptes_supprimes: comptes.map((u) => u.email),
        dolibarr,
      },
    });
    return { id, dolibarr };
  }
}
