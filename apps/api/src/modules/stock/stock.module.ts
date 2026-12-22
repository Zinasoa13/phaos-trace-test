import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Produit } from '../products/entities/produit.entity';
import { Organization } from '../organizations/entities/organization.entity';
import { DolibarrModule } from '../dolibarr/dolibarr.module';
import { StockService } from './stock.service';
import { StockController } from './stock.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Produit, Organization]), DolibarrModule],
  controllers: [StockController],
  providers: [StockService],
  exports: [StockService],
})
export class StockModule {}
