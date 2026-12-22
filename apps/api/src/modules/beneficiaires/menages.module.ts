import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Beneficiaire } from './entities/beneficiaire.entity';
import { MenagesController } from './menages.controller';
import { MenagesService } from './menages.service';
import { MenagesAnomaliesService } from './menages-anomalies.service';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Beneficiaire, AlerteAnomalie])],
  controllers: [MenagesController],
  providers: [MenagesService, MenagesAnomaliesService],
  exports: [MenagesService, MenagesAnomaliesService],
})
export class MenagesModule {}
