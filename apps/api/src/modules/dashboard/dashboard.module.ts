import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Abonnement } from '../abonnements/entities/abonnement.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { User } from '../identity/users/entities/user.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { Projet } from '../projets/entities/projet.entity';
import { Produit } from '../products/entities/produit.entity';
import { Vente } from '../ventes/entities/vente.entity';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';
import { SuiviUsageSAV } from '../sav/entities/suivi-usage-sav.entity';
import { CartographieService } from './cartographie.service';
import {
  DashboardController,
  CartographieController,
} from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { DashboardReportsSyncListener } from './dashboard-reports-sync.listener';

@Module({
  imports: [
    EventEmitterModule,
    TypeOrmModule.forFeature([
      Abonnement,
      Beneficiaire,
      Distribution,
      User,
      CodeQR,
      Organization,
      Projet,
      Produit,
      Vente,
      Retour,
      Rebut,
      SuiviUsageSAV,
    ]),
  ],
  controllers: [DashboardController, CartographieController],
  providers: [
    DashboardService,
    CartographieService,
    DashboardReportsSyncListener,
  ],
  exports: [DashboardService, CartographieService],
})
export class DashboardModule {}
