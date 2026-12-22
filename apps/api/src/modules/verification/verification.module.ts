import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { VenteProduit } from '../ventes/entities/vente-produit.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Retour } from '../sav/entities/retour.entity';
import { Rebut } from '../sav/entities/rebut.entity';
import { VerificationController } from './verification.controller';
import { VerificationListener } from './verification.listener';
import { VerificationService } from './verification.service';

@Module({
  imports: [
    RedisModule,
    TypeOrmModule.forFeature([
      VenteProduit,
      Distribution,
      Retour,
      Rebut,
      AlerteAnomalie,
      CodeQR,
    ]),
  ],
  controllers: [VerificationController],
  providers: [VerificationService, VerificationListener],
  exports: [VerificationService],
})
export class VerificationModule {}
