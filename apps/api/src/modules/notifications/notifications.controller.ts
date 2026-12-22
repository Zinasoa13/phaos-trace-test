import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../identity/users/entities/user.entity';
import { NotificationsService, type FiltreNotifications } from './notifications.service';

const FILTRES: readonly FiltreNotifications[] = ['toutes', 'non_lues', 'lues'];

/** Centre de notifications de l'utilisateur connecté (tous rôles). */
@Controller('api/v1/notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async lister(
    @CurrentUser() user: User,
    @Query('filtre') filtre?: string,
    @Query('limite') limite?: string,
  ) {
    const filtreValide = FILTRES.includes(filtre as FiltreNotifications)
      ? (filtre as FiltreNotifications)
      : 'toutes';
    const limiteNumerique = Number.parseInt(limite ?? '', 10);
    const data = await this.notificationsService.lister(
      user.id,
      filtreValide,
      Number.isFinite(limiteNumerique) ? limiteNumerique : 50,
    );
    return { success: true, data };
  }

  @Get('compteur')
  async compteur(@CurrentUser() user: User) {
    const nonLues = await this.notificationsService.compterNonLues(user.id);
    return { success: true, data: { non_lues: nonLues } };
  }

  @Patch('lire-tout')
  async marquerToutesLues(@CurrentUser() user: User) {
    const total = await this.notificationsService.marquerToutesLues(user.id);
    return { success: true, data: { total } };
  }

  @Patch(':id/lue')
  async marquerLue(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    const data = await this.notificationsService.marquerLue(user.id, id);
    return { success: true, data };
  }

  @Delete()
  async toutEffacer(@CurrentUser() user: User) {
    const total = await this.notificationsService.toutEffacer(user.id);
    return { success: true, data: { total } };
  }
}
