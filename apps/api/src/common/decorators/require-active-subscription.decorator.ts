import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { Roles } from '../decorators/roles.decorator';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { SubscriptionActiveGuard } from '../guards/subscription-active.guard';

export const REQUIRE_ACTIVE_SUBSCRIPTION_KEY = 'require_active_subscription';

/**
 * Décorateur composite pour les routes soumises à un abonnement client actif (30 jours).
 * Applique optionnellement les rôles autorisés, puis exécute JwtAuthGuard, RolesGuard
 * et SubscriptionActiveGuard (renvoyant 403 SUBSCRIPTION_EXPIRED si expiré/inactif).
 */
export function RequireActiveSubscription(...roles: string[]) {
  const decorators = [
    SetMetadata(REQUIRE_ACTIVE_SUBSCRIPTION_KEY, true),
    UseGuards(JwtAuthGuard, RolesGuard, SubscriptionActiveGuard),
  ];

  if (roles.length > 0) {
    decorators.unshift(Roles(...roles));
  }

  return applyDecorators(...decorators);
}