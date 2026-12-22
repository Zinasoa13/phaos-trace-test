import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DolibarrModule } from '../dolibarr/dolibarr.module';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { Projet } from './entities/projet.entity';
import { ProjetRegion } from './entities/projet-region.entity';
import { ProjetsController } from './projets.controller';
import { ProjetsService } from './projets.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Projet, ProjetRegion, Distribution, Organization]),
    DolibarrModule,
  ],
  controllers: [ProjetsController],
  providers: [ProjetsService],
  exports: [ProjetsService],
})
export class ProjetsModule {}
