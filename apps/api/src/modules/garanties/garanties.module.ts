import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Garantie } from './entities/garantie.entity';
import { Produit } from '../products/entities/produit.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { User } from '../identity/users/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { GarantiesController } from './garanties.controller';
import { GarantiesService } from './garanties.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Garantie, Produit, Beneficiaire, User]),
    EventEmitterModule,
    AuditModule,
  ],
  controllers: [GarantiesController],
  providers: [GarantiesService],
  exports: [TypeOrmModule, GarantiesService],
})
export class GarantiesModule {}
