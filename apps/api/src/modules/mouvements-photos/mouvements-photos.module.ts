import { Module } from '@nestjs/common';
import { MouvementsPhotosController } from './mouvements-photos.controller';
import { MouvementsPhotosService } from './mouvements-photos.service';

/**
 * Section « Historique des mouvements » du superadmin : photos prises
 * pendant les distributions, ventes, retours et rebuts.
 * (AuditModule et NotificationsModule sont globaux.)
 */
@Module({
  controllers: [MouvementsPhotosController],
  providers: [MouvementsPhotosService],
})
export class MouvementsPhotosModule {}
