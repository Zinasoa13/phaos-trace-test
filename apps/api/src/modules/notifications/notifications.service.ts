import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, Not, Repository } from 'typeorm';
import { RoleName } from '../../common/enums';
import { User } from '../identity/users/entities/user.entity';
import { Organization } from '../organizations/entities/organization.entity';
import {
  Notification,
  type NiveauNotification,
} from './entities/notification.entity';
import { NotificationsGateway } from './notifications.gateway';

/** Qui doit recevoir la notification. Les critères se cumulent (union). */
export interface CibleNotification {
  utilisateurIds?: (string | null | undefined)[];
  roles?: RoleName[];
  organisationIds?: (string | null | undefined)[];
  /** Codes d'organisation (ex. `Produit.entreprise`). */
  organisationCodes?: (string | null | undefined)[];
  /** Utilisateurs à ne pas notifier (typiquement l'auteur de l'action). */
  exclure?: (string | null | undefined)[];
}

export interface ContenuNotification {
  type: string;
  niveau: NiveauNotification;
  titre: string;
  message: string;
  /** Lien par rôle du destinataire ; `defaut` sert pour les autres rôles. */
  liens?: Partial<Record<RoleName | 'defaut', string>>;
  metadata?: Record<string, any>;
  /** Clé de déduplication : une seule notification par destinataire et par clé. */
  cleDedup?: string;
}

export type FiltreNotifications = 'toutes' | 'non_lues' | 'lues';

const LIMITE_MAX = 100;

const nettoyer = (valeurs?: (string | null | undefined)[]): string[] =>
  [...new Set((valeurs ?? []).filter((v): v is string => typeof v === 'string' && v.length > 0))];

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Organization)
    private readonly organizationsRepository: Repository<Organization>,
    private readonly gateway: NotificationsGateway,
  ) {}

  /**
   * Crée et diffuse une notification. Ne lève jamais d'exception : une
   * notification manquée ne doit pas faire échouer le traitement métier.
   */
  async emettre(cible: CibleNotification, contenu: ContenuNotification): Promise<number> {
    try {
      const destinataires = await this.resoudreDestinataires(cible);
      if (destinataires.length === 0) return 0;

      const lignes = destinataires.map(({ id, role }) => ({
        destinataire_id: id,
        type: contenu.type,
        niveau: contenu.niveau,
        titre: contenu.titre.slice(0, 160),
        message: contenu.message,
        lien: (role && contenu.liens?.[role]) || contenu.liens?.defaut || null,
        metadata: contenu.metadata ?? null,
        cle_dedup: contenu.cleDedup ? contenu.cleDedup.slice(0, 200) : null,
      }));

      const resultat = await this.notificationsRepository
        .createQueryBuilder()
        .insert()
        .into(Notification)
        .values(lignes)
        .orIgnore()
        .returning('*')
        .execute();

      const creees = (resultat.raw as Notification[]) ?? [];
      for (const notification of creees) this.gateway.envoyer(notification);
      return creees.length;
    } catch (erreur) {
      this.logger.error(
        `Notification "${contenu.type}" non émise : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
      );
      return 0;
    }
  }

  private async resoudreDestinataires(
    cible: CibleNotification,
  ): Promise<{ id: string; role: RoleName | null }[]> {
    const utilisateurIds = nettoyer(cible.utilisateurIds);
    const roles = [...new Set(cible.roles ?? [])];
    const organisationIds = nettoyer(cible.organisationIds);
    const codes = nettoyer(cible.organisationCodes);

    if (codes.length > 0) {
      const organisations = await this.organizationsRepository.find({
        select: { id: true },
        where: { code: In(codes) },
      });
      organisationIds.push(...organisations.map((o) => o.id));
    }

    if (utilisateurIds.length === 0 && roles.length === 0 && organisationIds.length === 0) {
      return [];
    }

    const requete = this.usersRepository
      .createQueryBuilder('u')
      .leftJoin('u.role', 'r')
      .select(['u.id AS id', 'r.name AS role'])
      .where('u.isActive = true')
      .andWhere('u.isSuspended = false')
      .andWhere(
        new Brackets((qb) => {
          qb.where('1 = 0');
          if (utilisateurIds.length) qb.orWhere('u.id IN (:...utilisateurIds)', { utilisateurIds });
          if (roles.length) qb.orWhere('r.name IN (:...roles)', { roles });
          if (organisationIds.length) {
            qb.orWhere('u.organizationId IN (:...organisationIds)', {
              organisationIds: [...new Set(organisationIds)],
            });
          }
        }),
      );

    const exclus = new Set(nettoyer(cible.exclure));
    const lignes = await requete.getRawMany<{ id: string; role: RoleName | null }>();
    const vus = new Set<string>();
    return lignes.filter((l) => {
      if (exclus.has(l.id) || vus.has(l.id)) return false;
      vus.add(l.id);
      return true;
    });
  }

  async lister(utilisateurId: string, filtre: FiltreNotifications = 'toutes', limite = 50) {
    const base = { destinataire_id: utilisateurId, effacee_le: IsNull() };
    const where =
      filtre === 'non_lues'
        ? { ...base, lue_le: IsNull() }
        : filtre === 'lues'
          ? { ...base, lue_le: Not(IsNull()) }
          : base;

    const [notifications, nonLues] = await Promise.all([
      this.notificationsRepository.find({
        where,
        order: { date_creation: 'DESC' },
        take: Math.min(Math.max(limite, 1), LIMITE_MAX),
      }),
      this.compterNonLues(utilisateurId),
    ]);
    return { notifications, non_lues: nonLues };
  }

  compterNonLues(utilisateurId: string): Promise<number> {
    return this.notificationsRepository.count({
      where: { destinataire_id: utilisateurId, lue_le: IsNull(), effacee_le: IsNull() },
    });
  }

  async marquerLue(utilisateurId: string, id: string): Promise<Notification> {
    const notification = await this.notificationsRepository.findOne({
      where: { id, destinataire_id: utilisateurId, effacee_le: IsNull() },
    });
    if (!notification) throw new NotFoundException('Notification introuvable.');
    if (!notification.lue_le) {
      notification.lue_le = new Date();
      await this.notificationsRepository.save(notification);
      this.gateway.signalerSynchronisation(utilisateurId);
    }
    return notification;
  }

  async marquerToutesLues(utilisateurId: string): Promise<number> {
    const resultat = await this.notificationsRepository.update(
      { destinataire_id: utilisateurId, lue_le: IsNull(), effacee_le: IsNull() },
      { lue_le: new Date() },
    );
    this.gateway.signalerSynchronisation(utilisateurId);
    return resultat.affected ?? 0;
  }

  /**
   * Efface toutes les notifications de l'utilisateur. Les notifications sans
   * clé de déduplication sont supprimées ; les autres sont masquées pour ne
   * pas être recréées par les tâches planifiées.
   */
  async toutEffacer(utilisateurId: string): Promise<number> {
    const maintenant = new Date();
    const [supprimees, masquees] = await Promise.all([
      this.notificationsRepository.delete({ destinataire_id: utilisateurId, cle_dedup: IsNull() }),
      this.notificationsRepository.update(
        { destinataire_id: utilisateurId, cle_dedup: Not(IsNull()), effacee_le: IsNull() },
        { effacee_le: maintenant, lue_le: maintenant },
      ),
    ]);
    this.gateway.signalerSynchronisation(utilisateurId);
    return (supprimees.affected ?? 0) + (masquees.affected ?? 0);
  }
}
