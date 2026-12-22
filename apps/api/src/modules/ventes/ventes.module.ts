import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Vente } from './entities/vente.entity';
import { VenteProduit } from './entities/vente-produit.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { PiecePreuve } from '../proofs/entities/piece-preuve.entity';
import { Produit } from '../products/entities/produit.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { User } from '../identity/users/entities/user.entity';
import { Role } from '../identity/roles/entities/role.entity';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { DolibarrModule } from '../dolibarr/dolibarr.module';
import { VentesController } from './ventes.controller';
import { VentesService } from './ventes.service';
import { AcheteursController } from './acheteurs.controller';
import { AcheteursService } from './acheteurs.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Vente,
      VenteProduit,
      Beneficiaire,
      PiecePreuve,
      Produit,
      CodeQR,
      User,
      Role,
      AlerteAnomalie,
    ]),
    EventEmitterModule,
    DolibarrModule,
  ],
  controllers: [VentesController, AcheteursController],
  providers: [VentesService, AcheteursService],
  exports: [TypeOrmModule, VentesService],
})
export class VentesModule {}
