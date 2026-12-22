import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProjetRegion } from '../projets/entities/projet-region.entity';
import { ProjetsModule } from '../projets/projets.module';
import { Vente } from '../ventes/entities/vente.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Projet } from '../projets/entities/projet.entity';
import { ReportsController } from './reports.controller';
import { SuperadminReportService } from './superadmin-report.service';
import { UnifiedReportService } from './unified-report.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ProjetRegion, Vente, Distribution, Projet]),
    ProjetsModule,
  ],
  controllers: [ReportsController],
  providers: [SuperadminReportService, UnifiedReportService],
  exports: [SuperadminReportService, UnifiedReportService],
})
export class ReportsModule {}
