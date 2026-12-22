import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import * as path from 'path';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { appConfig, databaseConfig, redisConfig, jwtConfig, authConfig, superAdminConfig, dolibarrConfig } from './config/configuration';
import { validate } from './config/env.validation';

import { DatabaseModule } from './database/database.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { SecurityModule } from './infrastructure/security/security.module';
import { AuditModule } from './modules/audit/audit.module';
import { RolesModule } from './modules/identity/roles/roles.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { ProjetsModule } from './modules/projets/projets.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SessionsModule } from './modules/identity/sessions/sessions.module';
import { UsersModule } from './modules/identity/users/users.module';
import { AuthModule } from './modules/identity/auth/auth.module';
import { DolibarrModule } from './modules/dolibarr/dolibarr.module';
import { ImportsModule } from './modules/imports/imports.module';
import { ProductsModule } from './modules/products/products.module';
import { QrModule } from './modules/qr/qr.module';
import { AlertesModule } from './modules/alertes/alertes.module';
import { DistributionsModule } from './modules/all.module';
import { MailModule } from './modules/mail/mail.module';
import { AbonnementsModule } from './modules/abonnements/abonnements.module';
import { VentesModule } from './modules/ventes/ventes.module';
import { SavModule } from './modules/sav/sav.module';
import { GarantiesModule } from './modules/garanties/garanties.module';
import { ReportsModule } from './modules/reports/reports.module';
import { MenagesModule } from './modules/beneficiaires/menages.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { VerificationModule } from './modules/verification/verification.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { HistoriqueModule } from './modules/historique/historique.module';
import { MouvementsPhotosModule } from './modules/mouvements-photos/mouvements-photos.module';

@Module({
  imports: [
    CommonModule,
    // Configuration centralisée avec validation
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, redisConfig, jwtConfig, authConfig, superAdminConfig, dolibarrConfig],
      validate,
      envFilePath: [
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), 'apps/api/.env'),
      ],
    }),

    // Modules d'infrastructure globale
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    DatabaseModule,
    RedisModule,
    SecurityModule,
    AuditModule,

    // Modules métier d'identité, organisations et abonnements
    RolesModule,
    OrganizationsModule,
    ProjetsModule,
    SubscriptionsModule,
    SessionsModule,
    UsersModule,
    AuthModule,

    // Module d'intégration Dolibarr (tiers, produits, stock)
    DolibarrModule,

    // Modules d'importations, lots et produits (Tâche 2.1)
    ImportsModule,
    ProductsModule,

    // Module de génération et gestion des codes QR (Tâche 3.1)
    QrModule,

    AlertesModule,
    DistributionsModule,

    // Module de gestion des abonnements clients 1 mois (Tâche 1.1 v2)
    AbonnementsModule,

    // Module des ventes (3 canaux : Revendeur, Ménage Agent, Ménage Revendeur)
    VentesModule,

    // Module SAV (Retours / Rebuts / Garantie)
    SavModule,
    GarantiesModule,
    ReportsModule,
    MenagesModule,
    DashboardModule,
    VerificationModule,

    // Centre de notifications (cloche des trois espaces)
    NotificationsModule,
    HistoriqueModule,
    MouvementsPhotosModule,

	// Sender mail
	MailModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
