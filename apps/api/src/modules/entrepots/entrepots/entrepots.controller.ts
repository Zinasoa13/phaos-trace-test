import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RequireActiveSubscription } from '../../../common/decorators/require-active-subscription.decorator';
import { RoleName } from '../../../common/enums';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CreateEntrepotDto } from '../dto/create-entrepot.dto';
import { UpdateEntrepotDto } from '../dto/update-entrepot.dto';
import { EntrepotsService } from './entrepots.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { User } from '../../identity/users/entities/user.entity';

@Controller(['api/v1/entrepots', 'entrepots'])
@RequireActiveSubscription()
export class EntrepotsController {
  constructor(private readonly entrepotsService: EntrepotsService) {}

  @Get('mon-stock')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
  )
  async obtenirMonStock(@CurrentUser() user: User) {
    return {
      success: true,
      data: await this.entrepotsService.obtenirMonStock(user),
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    // L'agent terrain choisit l'entrepôt de réintégration (retour / rebut SAV).
    // Il ne voit que les entrepôts de son entreprise (filtre du service).
    RoleName.AGENT_TERRAIN,
  )
  async lister(@CurrentUser() user: User) {
    return { success: true, data: await this.entrepotsService.lister(user) };
  }

  @Get('lots-disponibles')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
  )
  async listerLotsDisponibles(@CurrentUser() user: User) {
    return {
      success: true,
      data: await this.entrepotsService.listerLotsDisponibles(user),
    };
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.SUPERADMIN)
  async creer(@Body() dto: CreateEntrepotDto, @CurrentUser() user: User) {
    return {
      success: true,
      message: 'Entrepôt créé et stock synchronisé avec Dolibarr.',
      data: await this.entrepotsService.creer(dto, user?.id),
    };
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.SUPERADMIN)
  async mettreAJour(
    @Param('id') id: string,
    @Body() dto: UpdateEntrepotDto,
    @CurrentUser() user: User,
  ) {
    return {
      success: true,
      message: 'Entrepôt mis à jour et stock synchronisé avec Dolibarr.',
      data: await this.entrepotsService.mettreAJour(id, dto, user?.id),
    };
  }

}
