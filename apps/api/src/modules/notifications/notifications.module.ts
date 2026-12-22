import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../identity/users/entities/user.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { Produit } from '../products/entities/produit.entity';
import { Projet } from '../projets/entities/projet.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { SuiviUsageSAV } from '../sav/entities/suivi-usage-sav.entity';
import { Abonnement } from '../abonnements/entities/abonnement.entity';
import { Notification } from './entities/notification.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsGateway } from './notifications.gateway';
import { NotificationsController } from './notifications.controller';
import { NotificationsListener } from './notifications.listener';
import { NotificationsScheduler } from './notifications.scheduler';
import { NotificationsStockGarantiesWatcher } from './notifications-stock-garanties.watcher';
import { ProjetsModule } from '../projets/projets.module';

/**
 * Centre de notifications des trois espaces (Superadmin, Entreprise, Ministère).
 * Global : tout module peut injecter `NotificationsService` sans import explicite.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      User,
      Organization,
      Produit,
      Projet,
      Beneficiaire,
      SuiviUsageSAV,
      Abonnement,
    ]),
    JwtModule.register({}),
    // Alertes de distribution (centre d'alertes du superadmin).
    ProjetsModule,
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsGateway,
    NotificationsListener,
    NotificationsScheduler,
    NotificationsStockGarantiesWatcher,
  ],
  exports: [NotificationsService, NotificationsGateway],
})
export class NotificationsModule {}
