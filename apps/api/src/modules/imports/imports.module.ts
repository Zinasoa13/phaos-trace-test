import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { LotImport } from './entities/lot-import.entity';
import { LotProduit } from '../products/entities/lot-produit.entity';
import { Produit } from '../products/entities/produit.entity';
import { Beneficiaire } from '../beneficiaires/entities/beneficiaire.entity';
import { Distribution } from '../distributions/entities/distribution.entity/distribution.entity';
import { Projet } from '../projets/entities/projet.entity';
import { ImportsController } from './imports.controller';
import { ImportsService } from './imports.service';
import { ExcelParserService } from './excel-parser.service';
import { SerialLotGeneratorService } from './serial-lot-generator.service';
import { ControleConformiteService } from './controle-conformite.service';
import { DolibarrModule } from '../dolibarr/dolibarr.module';
import { ProductsModule } from '../products/products.module';
import { AbonnementsModule } from '../abonnements/abonnements.module';
import { RolesModule } from '../identity/roles/roles.module';
import { Organization } from '../organizations/entities/organization.entity';
import { User } from '../identity/users/entities/user.entity';
import { AlerteAnomalie } from '../qr/entities/alerte-anomalie.entity';
import { ClientsAnomaliesService } from './clients-anomalies.service';
import { ClientsInstitutionnelsService } from './clients-institutionnels.service';
import { ProduitsAnomaliesService } from './produits-anomalies.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      LotImport,
      LotProduit,
      Produit,
      Beneficiaire,
      Distribution,
      Projet,
      Organization,
      User,
      AlerteAnomalie,
    ]),
    EventEmitterModule,
    DolibarrModule,
    ProductsModule,
    AbonnementsModule,
    RolesModule,
  ],
  controllers: [ImportsController],
  providers: [
    ImportsService,
    ExcelParserService,
    SerialLotGeneratorService,
    ControleConformiteService,
    ClientsAnomaliesService,
    ClientsInstitutionnelsService,
    ProduitsAnomaliesService,
  ],
  exports: [
    TypeOrmModule,
    ImportsService,
    ExcelParserService,
    SerialLotGeneratorService,
    ControleConformiteService,
  ],
})
export class ImportsModule {}
