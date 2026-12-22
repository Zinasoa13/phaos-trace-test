import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RoleName } from '../../../common/enums';
import { AlertesService } from './alertes.service';
import type { CouleurAlerte, StatutAlerte } from '../entities/alerte.entity';

@Controller('api/v1/alertes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.SUPERADMIN, RoleName.RESPONSABLE_ENTREPRISE, RoleName.RESPONSABLE_PRODUIT)
export class AlertesController {
  constructor(private readonly alertesService: AlertesService) {}

  @Get()
  async listerAlertes(
    @Query('statut') statut?: StatutAlerte,
    @Query('couleur') couleur?: CouleurAlerte,
    @Query('type_anomalie') typeAnomalie?: string,
  ) {
    const data = await this.alertesService.obtenirAlertes({
      statut,
      couleur,
      typeAnomalie,
    });
    return {
      success: true,
      data,
    };
  }

  @Patch(':id/traiter')
  @Roles(RoleName.SUPERADMIN)
  async traiterAlerte(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.alertesService.changerStatut(id, 'resolue');
    return {
      success: true,
      message: 'Alerte marquée comme traitée.',
      data,
    };
  }
}
