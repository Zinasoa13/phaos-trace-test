import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { RoleName, OrganizationType } from '../enums';

@Injectable()
export class OrganizationScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Accès refusé : utilisateur non authentifié.');
    }

    // Le SUPERADMIN a un accès transversal complet
    if (user.role?.name === RoleName.SUPERADMIN) {
      return true;
    }

    // Extraction de l'organisation visée dans les paramètres de route, query ou body
    const targetOrgId =
      request.params?.organizationId ||
      request.params?.orgId ||
      request.query?.organizationId ||
      request.body?.organizationId;

    // Si aucune organisation spécifique n'est ciblée dans les paramètres, la requête est acceptée
    // et le service sous-jacent applique le filtre user.organizationId
    if (!targetOrgId) {
      return true;
    }

    // Si l'utilisateur appartient à l'organisation interne PHAOS, il peut avoir des droits transversaux sur stock/produits
    if (user.organization?.type === OrganizationType.PHAOS) {
      return true;
    }

    // Vérification de l'isolation stricte : un responsable d'entreprise ne peut cibler que sa propre organisation
    if (user.organizationId !== targetOrgId) {
      throw new ForbiddenException(
        "Accès refusé : vous n'avez pas l'autorisation d'accéder aux données d'une autre organisation.",
      );
    }

    return true;
  }
}
