import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { GarantiesService } from './garanties.service';

@Controller('api/v1/garanties')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GarantiesController {
  constructor(private readonly garantiesService: GarantiesService) {}

  @Get()
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async listerGaranties() {
    return {
      success: true,
      data: await this.garantiesService.listerGaranties(),
    };
  }

  @Get('numero-serie/:numero')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async obtenirParNumeroSerie(@Param('numero') numero: string) {
    return {
      success: true,
      data: await this.garantiesService.obtenirParNumeroSerie(numero),
    };
  }

  @Get('produit/:produitId')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.AGENT_TERRAIN,
  )
  async obtenirParProduit(
    @Param('produitId', ParseUUIDPipe) produitId: string,
  ) {
    return {
      success: true,
      data: await this.garantiesService.obtenirParProduit(produitId),
    };
  }
}
