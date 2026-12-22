import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RoleName } from '../../../common/enums';
import {
  AlerteAnomalieService,
} from './alerte-anomalie.service';
import {
  StatutAlerte,
  CouleurAlerte,
} from '../entities/alerte-anomalie.entity';

@Controller('api/v1/anomalies')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AlerteAnomalieController {
  constructor(
    private readonly alerteAnomalieService: AlerteAnomalieService,
  ) {}

  /**
   * GET /api/v1/anomalies
   * Récupère les anomalies filtrées par statut ou couleur.
   */
  @Get()
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE, RoleName.RESPONSABLE_PRODUIT)
  async obtenirAlertes(
    @Query('statut') statut?: StatutAlerte,
    @Query('couleur') couleur?: CouleurAlerte,
  ) {
    const alertes = await this.alerteAnomalieService.obtenirAlertes({
      statut,
      couleur,
    });
    return {
      success: true,
      data: alertes,
    };
  }

  /**
   * GET /api/v1/anomalies/:id
   */
  @Get(':id')
  @Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE)
  async obtenirAlerteParId(@Param('id') id: string) {
    const alerte = await this.alerteAnomalieService.obtenirAlerteParId(id);
    return {
      success: true,
      data: alerte,
    };
  }

  /**
   * PATCH /api/v1/anomalies/:id/statut
   * Met à jour le statut d'une anomalie ('ouverte', 'en_cours', 'resolue').
   */
  @Patch(':id/statut')
  @Roles(RoleName.SUPERADMIN)
  async changerStatut(
    @Param('id') id: string,
    @Body('statut') statut: StatutAlerte,
  ) {
    const alerte = await this.alerteAnomalieService.changerStatut(id, statut);
    return {
      success: true,
      message: `Statut de l'alerte mis à jour vers "${statut}".`,
      data: alerte,
    };
  }

  @Patch(':id/traiter')
  @Roles(RoleName.SUPERADMIN)
  async traiter(@Param('id') id: string) {
    const anomalie = await this.alerteAnomalieService.traiter(id);
    return {
      success: true,
      message: 'Anomalie traitée.',
      data: anomalie,
    };
  }
}
