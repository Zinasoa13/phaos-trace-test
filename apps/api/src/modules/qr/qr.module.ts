import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QrCodeGeneratorService } from './qr-code-generator.service';
import { QrStorageService } from './qr-storage/qr-storage.service';
import { QrService } from './qr.service';
import { QrController } from './qr.controller';
import { CodeQR } from './entities/code-qr.entity';
import { Produit } from '../products/entities/produit.entity';
import { AlerteAnomalie } from './entities/alerte-anomalie.entity';
import { LabelPdfService } from './label-pdf/label-pdf.service';
import { AlerteAnomalieService } from './alerte-anomalie/alerte-anomalie.service';
import { AlerteAnomalieController } from './alerte-anomalie/alerte-anomalie.controller';
import { QrAlertsGateway } from './qr-alerts.gateway';
import { Entrepot } from '../entrepots/entities/entrepot.entity';
import { EventEmitterModule } from '@nestjs/event-emitter';

@Module({
  imports: [
    TypeOrmModule.forFeature([CodeQR, Produit, AlerteAnomalie, Entrepot]),
    EventEmitterModule,
  ],
  controllers: [QrController, AlerteAnomalieController],
  providers: [
    QrCodeGeneratorService,
    QrStorageService,
    QrService,
    LabelPdfService,
    AlerteAnomalieService,
    QrAlertsGateway,
  ],
  exports: [
    QrService,
    QrStorageService,
    QrCodeGeneratorService,
    LabelPdfService,
    AlerteAnomalieService,
    QrAlertsGateway,
  ],
})
export class QrModule {}
