import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RoleName } from '../../../common/enums';
import { AbonnementsService } from './abonnements.service';
import { StatutAbonnement } from '../enums/statut-abonnement.enum';
import { User } from '../../identity/users/entities/user.entity';

/**
 * Contrôleur REST d'administration et de consultation des abonnements clients (Tâches 1.3 & 1.6).
 */
@Controller('api/v1/abonnements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AbonnementsController {
  constructor(private readonly abonnementsService: AbonnementsService) {}

  /**
   * GET /api/v1/abonnements/me
   * Retourne l'état d'abonnement du compte connecté pour les bannières client Web/Mobile.
   */
  @Get('me')
  async obtenirMonAbonnement(@CurrentUser() user: User) {
    const roleName =
      typeof user.role === 'string' ? user.role : user.role?.name ?? '';
    const data = await this.abonnementsService.obtenirMonAbonnement(
      user.id,
      roleName,
    );
    return {
      success: true,
      data,
    };
  }

  /**
   * GET /api/v1/abonnements
   * Liste l'ensemble des abonnements clients (réservé SUPERADMIN).
   */
  @Get()
  @Roles(RoleName.SUPERADMIN)
  async listerAbonnements(@Query('statut') statut?: StatutAbonnement) {
    const abonnements = await this.abonnementsService.listerAbonnements(statut);
    return {
      success: true,
      data: abonnements,
    };
  }

  /**
   * POST /api/v1/abonnements/:id/reactiver
   * Réactive un abonnement pour une nouvelle période de 30 jours (réservé SUPERADMIN).
   */
  @Post(':id/reactiver')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async reactiverAbonnement(@Param('id', new ParseUUIDPipe()) id: string) {
    const abonnement = await this.abonnementsService.reactiverAbonnement(id);
    return {
      success: true,
      message: 'Abonnement réactivé avec succès pour une durée de 30 jours.',
      data: abonnement,
    };
  }
}
