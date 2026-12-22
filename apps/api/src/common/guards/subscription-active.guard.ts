import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AbonnementsService } from '../../modules/abonnements/abonnements/abonnements.service';
import {
  StatutAbonnement,
  estRoleEligibleAbonnement,
} from '../../modules/abonnements/enums/statut-abonnement.enum';

/**
 * Guard NestJS vérifiant la validité de l'abonnement d'un mois pour les rôles clients
 * (`RESPONSABLE_ENTREPRISE`, `MINISTERE`).
 *
 * Laisse passer `SUPERADMIN`, `RESPONSABLE_PRODUIT` et les `AGENT_TERRAIN` (acteurs indépendants).
 * Lève HTTP 403 Forbidden avec `code: 'SUBSCRIPTION_EXPIRED'` si l'abonnement est expiré ou inactif.
 */
@Injectable()
export class SubscriptionActiveGuard implements CanActivate {
  constructor(private readonly abonnementsService: AbonnementsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: any }>();
    const user = request?.user;

    if (!user || !user.id) {
      return true;
    }

    const rawRole =
      typeof user.role === 'string' ? user.role : user.role?.name ?? '';
    const roleName = String(rawRole).trim().toUpperCase();

    if (!roleName || !estRoleEligibleAbonnement(roleName)) {
      return true;
    }

    const abonnement = await this.abonnementsService.findByUtilisateurId(
      user.id,
    );

    if (!abonnement) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'SUBSCRIPTION_EXPIRED',
        message:
          "Aucun abonnement actif n'est associé à votre compte. Veuillez contacter le Superadmin.",
      });
    }

    const maintenant = new Date();
    if (!abonnement.estActifEtValide(maintenant)) {
      if (
        abonnement.statut === StatutAbonnement.ACTIF &&
        maintenant.getTime() >= new Date(abonnement.date_expiration).getTime()
      ) {
        abonnement.marquerExpire();
        await this.abonnementsService.save(abonnement);
      }

      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        code: 'SUBSCRIPTION_EXPIRED',
        message:
          "Votre abonnement d'un mois est expiré ou inactif. L'accès à votre interface est bloqué jusqu'à réactivation par le Superadmin.",
        date_expiration: abonnement.date_expiration,
        pourcentage_restant: abonnement.calculerPourcentageRestant(maintenant),
      });
    }

    return true;
  }
}
