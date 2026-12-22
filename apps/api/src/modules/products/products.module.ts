import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Produit } from './entities/produit.entity';
import { LotProduit } from './entities/lot-produit.entity';
import { LotImport } from '../imports/entities/lot-import.entity';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { DolibarrModule } from '../dolibarr/dolibarr.module';
import { ProductHistoryService } from './product-history.service';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { Entrepot } from '../entrepots/entities/entrepot.entity';
import { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { RolesGuard } from '../../common/guards/roles.guard';
import { QrModule } from '../qr/qr.module';
import { VenteProduit } from '../ventes/entities/vente-produit.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';
import { ProductTraceController } from './product-trace.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LotImport,
      LotProduit,
      Produit,
      CodeQR,
      Entrepot,
      PiecePreuve,
      VenteProduit,
      Distribution,
      Retour,
      Rebut,
    ]),
    DolibarrModule,
    QrModule,
  ],
  exports: [TypeOrmModule, ProductsService, ProductHistoryService],
  controllers: [ProductsController, ProductTraceController],
  providers: [ProductsService, ProductHistoryService, RolesGuard],
})
export class ProductsModule {}
