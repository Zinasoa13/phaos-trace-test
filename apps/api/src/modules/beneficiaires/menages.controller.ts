import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { FilterMenagesDto } from './dto/filter-menages.dto';
import { UpdateMenageDto } from './dto/update-menage.dto';
import { MenagesService } from './menages.service';
import { User } from '../identity/users/entities/user.entity';

@Controller('api/v1/menages')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MenagesController {
  constructor(private readonly menagesService: MenagesService) {}

  @Get()
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.MINISTERE,
  )
  async lister(
    @CurrentUser() user: User,
    @Query() filtres: FilterMenagesDto,
  ) {
    const data = await this.menagesService.lister(user, filtres);
    return {
      success: true,
      data,
    };
  }

  /**
   * GET /api/v1/menages/export — fichier Excel des ménages visibles (mêmes
   * filtres et même périmètre que la liste), avec le type de foyer.
   */
  @Get('export')
  @Roles(
    RoleName.SUPERADMIN,
    RoleName.RESPONSABLE_ENTREPRISE,
    RoleName.RESPONSABLE_PRODUIT,
    RoleName.MINISTERE,
  )
  async exporter(
    @CurrentUser() user: User,
    @Query() filtres: FilterMenagesDto,
    @Res() res: Response,
  ) {
    const fichier = await this.menagesService.exporterExcel(user, filtres);
    const date = new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Indian/Antananarivo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
      .format(new Date())
      .replace(/\//g, '');
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="menages_${date}.xlsx"`,
    );
    res.send(fichier);
  }

  /** Modification d'un ménage (superadmin uniquement). */
  @Patch(':id')
  @Roles(RoleName.SUPERADMIN)
  async modifier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenageDto,
    @CurrentUser() user: User,
  ) {
    return {
      success: true,
      message: 'Ménage mis à jour.',
      data: await this.menagesService.modifier(id, dto, user.id),
    };
  }

  /** Suppression d'un ménage sans historique (superadmin uniquement). */
  @Delete(':id')
  @Roles(RoleName.SUPERADMIN)
  async supprimer(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return {
      success: true,
      message: 'Ménage supprimé.',
      data: await this.menagesService.supprimer(id, user.id),
    };
  }
}
