import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Entrepot } from './entities/entrepot.entity';
import { Produit } from '../products/entities/produit.entity';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { EntrepotsService } from './entrepots/entrepots.service';
import { EntrepotsController } from './entrepots/entrepots.controller';
import { DolibarrModule } from '../dolibarr/dolibarr.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Entrepot, Produit, LotProduit, Organization]),
    EventEmitterModule,
    DolibarrModule,
  ],
  providers: [EntrepotsService],
  controllers: [EntrepotsController],
  exports: [TypeOrmModule, EntrepotsService],
})
export class EntrepotsModule {}
