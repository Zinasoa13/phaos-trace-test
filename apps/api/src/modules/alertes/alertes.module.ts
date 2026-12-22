import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Alerte } from './entities/alerte.entity';
import { AlertesService } from './alertes/alertes.service';
import { AlertesController } from './alertes/alertes.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Alerte])],
  controllers: [AlertesController],
  providers: [AlertesService],
  exports: [TypeOrmModule, AlertesService],
})
export class AlertesModule {}
