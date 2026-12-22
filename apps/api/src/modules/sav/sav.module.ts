import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MulterModule } from '@nestjs/platform-express';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { memoryStorage } from 'multer';
import { Retour } from './entities/retour.entity';
import { Rebut } from './entities/rebut.entity';
import { SuiviUsageSAV } from './entities/suivi-usage-sav.entity';
import { Remplacement } from './entities/remplacement.entity';
import { Produit } from '../products/entities/produit.entity';
import { Entrepot } from '../entrepots/entities/entrepot.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { User } from '../identity/users/entities/user.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { Garantie } from '../garanties/entities/garantie.entity';
import { Alerte } from '../alertes/entities/alerte.entity';
import { AuditModule } from '../audit/audit.module';
import { ProductsModule } from '../products/products.module';
import { RetoursController } from './retours.controller';
import { RetoursService } from './retours.service';
import { RebutsController } from './rebuts.controller';
import { RebutsService } from './rebuts.service';
import { SuiviUsageController } from './suivi-usage.controller';
import { SuiviUsageService } from './suivi-usage.service';
import { RemplacementsController } from './remplacements.controller';
import { RemplacementsService } from './remplacements.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Retour,
      Rebut,
      SuiviUsageSAV,
      Remplacement,
      Produit,
      Entrepot,
      CodeQR,
      PiecePreuve,
      User,
      Beneficiaire,
      Garantie,
      Alerte,
    ]),
    MulterModule.register({ storage: memoryStorage() }),
    EventEmitterModule,
    AuditModule,
    ProductsModule,
  ],
  controllers: [
    RetoursController,
    RebutsController,
    SuiviUsageController,
    RemplacementsController,
  ],
  providers: [
    RetoursService,
    RebutsService,
    SuiviUsageService,
    RemplacementsService,
  ],
  exports: [
    TypeOrmModule,
    RetoursService,
    RebutsService,
    SuiviUsageService,
    RemplacementsService,
  ],
})
export class SavModule {}
