import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { CodeQR } from '../qr/entities/code-qr.entity';
import { QrCodesService } from './qr-codes.service';

@Module({
  imports: [TypeOrmModule.forFeature([CodeQR, AlerteAnomalie])],
  providers: [QrCodesService],
  exports: [QrCodesService],
})
export class QrCodesModule {}
