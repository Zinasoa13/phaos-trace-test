import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import * as fs from 'fs';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleName } from '../../common/enums';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { User } from '../identity/users/entities/user.entity';
import { FiltreMouvementsPhotosDto } from './dto/filtre-mouvements-photos.dto';
import { MouvementsPhotosService } from './mouvements-photos.service';

/** Historique des photos prises pendant les mouvements (superadmin). */
@Controller('api/v1/mouvements-photos')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.SUPERADMIN)
export class MouvementsPhotosController {
  constructor(private readonly service: MouvementsPhotosService) {}

  @Get()
  async lister(@Query() filtres: FiltreMouvementsPhotosDto) {
    return { success: true, data: await this.service.lister(filtres) };
  }

  @Get('filtres')
  async options() {
    return { success: true, data: await this.service.options() };
  }

  /** Fichier de la photo ; `?telecharger=1` force le téléchargement. */
  @Get(':id/fichier')
  async fichier(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('telecharger') telecharger: string | undefined,
    @Res() res: Response,
  ) {
    const { chemin, typeMime, nomFichier } = await this.service.fichier(id);
    const ascii = nomFichier.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
    const disposition =
      telecharger === '1' || telecharger === 'true' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', typeMime);
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nomFichier)}`,
    );
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.setHeader('Cache-Control', 'private, max-age=300');
    fs.createReadStream(chemin).pipe(res);
  }

  @Delete(':id')
  async supprimer(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return {
      success: true,
      message: 'Pièce supprimée.',
      data: await this.service.supprimer(id, user.id),
    };
  }
}
