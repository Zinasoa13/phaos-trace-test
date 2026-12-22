import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireActiveSubscription } from '../../common/decorators/require-active-subscription.decorator';
import { User } from '../identity/users/entities/user.entity';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { CreateProjetDto } from './dto/create-projet.dto';
import { UpdateProjetDto } from './dto/update-projet.dto';
import { ProjetsService } from './projets.service';

@Controller('api/v1/projets')
@RequireActiveSubscription()
export class ProjetsController {
  constructor(private readonly projetsService: ProjetsService) {}

  /** Référentiel des 24 régions de Madagascar et de leurs chefs-lieux. */
  @Get('regions')
  listerRegions() {
    return {
      success: true,
      data: this.projetsService.listerRegions(),
    };
  }

  /** Liste les ministères et bailleurs (nom + ID) pour le formulaire projet. */
  @Get('institutions')
  async listerInstitutions() {
    return {
      success: true,
      data: await this.projetsService.listerInstitutions(),
    };
  }

  @Get()
  async lister(@CurrentUser() user: User) {
    return {
      success: true,
      data: await this.projetsService.lister(user),
    };
  }

  @Get('alertes-distribution')
  async obtenirAlertesDistribution(@CurrentUser() user: User) {
    return {
      success: true,
      data: await this.projetsService.obtenirAlertesDistribution(user),
    };
  }

  @Get(':id')
  async trouver(@Param('id') id: string, @CurrentUser() user: User) {
    return {
      success: true,
      data: await this.projetsService.trouverPourUtilisateur(id, user),
    };
  }

  @Post()
  @Roles(RoleName.SUPERADMIN)
  async creer(@Body() dto: CreateProjetDto) {
    return {
      success: true,
      message: 'Projet créé avec succès.',
      data: await this.projetsService.creer(dto),
    };
  }

  @Put(':id')
  @Roles(RoleName.SUPERADMIN)
  async modifier(@Param('id') id: string, @Body() dto: UpdateProjetDto) {
    return {
      success: true,
      message: 'Projet mis à jour avec succès.',
      data: await this.projetsService.modifier(id, dto),
    };
  }

  @Delete(':id')
  @Roles(RoleName.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  async supprimer(@Param('id') id: string) {
    await this.projetsService.supprimer(id);
    return {
      success: true,
      message: 'Projet supprimé avec succès.',
    };
  }
}
