import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SUBSCRIPTION_FEATURE_KEY } from '../decorators/subscription-feature.decorator';
import { RoleName, OrganizationType } from '../enums';
import { SubscriptionsService } from '../../modules/subscriptions/subscriptions.service';

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private subscriptionsService: SubscriptionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.getAllAndOverride<string>(
      SUBSCRIPTION_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredFeature) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();
    if (!user) {
      throw new ForbiddenException('Accès refusé : utilisateur non authentifié.');
    }

    // Le SUPERADMIN et les collaborateurs de l'organisation interne PHAOS ne dépendent pas d'un abonnement client
    if (user.role?.name === RoleName.SUPERADMIN) {
      return true;
    }

    if (user.organization?.type === OrganizationType.PHAOS) {
      return true;
    }

    if (!user.organizationId) {
      throw new ForbiddenException(
        "Accès refusé : vous n'êtes rattaché à aucune organisation cliente avec abonnement actif.",
      );
    }

    const hasAccess = await this.subscriptionsService.hasActiveFeature(
      user.organizationId,
      requiredFeature,
    );

    if (!hasAccess) {
      throw new ForbiddenException(
        `Accès refusé : votre organisation ne dispose pas d'un abonnement actif incluant la fonctionnalité [${requiredFeature}].`,
      );
    }

    return true;
  }
}
