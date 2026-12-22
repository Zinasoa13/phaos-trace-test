import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Distribution } from './distributions/entities/distribution.entity/distribution.entity';
import { Produit } from './products/entities/produit.entity';
import { CodeQR } from './qr/entities/code-qr.entity';
import { Entrepot } from './entrepots/entities/entrepot.entity';
import { AlerteAnomalie } from './qr/entities/alerte-anomalie.entity';
import { DistributionsController } from './distributions/distributions.controller';
import { DistributionsService } from './distributions/distributions.service';
import { DistributionDolibarrSyncProcessor } from './distributions/distribution-dolibarr-sync.processor';
import { RolesGuard } from '../common/guards/roles.guard';
import { StockModule } from './stock/stock.module';
import { EntrepotsModule } from './entrepots/entrepots.module';
import { AbonnementsModule } from './abonnements/abonnements.module';
import { DolibarrModule } from './dolibarr/dolibarr.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Distribution,
      Produit,
      CodeQR,
      Entrepot,
      AlerteAnomalie,
    ]),
    EventEmitterModule,
    StockModule,
    EntrepotsModule,
    AbonnementsModule,
    forwardRef(() => DolibarrModule),
  ],
  controllers: [DistributionsController],
  providers: [DistributionsService, DistributionDolibarrSyncProcessor, RolesGuard],
  exports: [TypeOrmModule, DistributionsService],
})
export class DistributionsModule {}