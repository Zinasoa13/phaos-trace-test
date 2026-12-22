import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { User } from './entities/user.entity';
import { Entrepot } from '../../entrepots/entities/entrepot.entity';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { RevendeursController } from './revendeurs.controller';
import { RolesModule } from '../roles/roles.module';
import { OrganizationsModule } from '../../organizations/organizations.module';
import { ProjetsModule } from '../../projets/projets.module';
import { DolibarrModule } from '../../dolibarr/dolibarr.module';
import { AbonnementsModule } from '../../abonnements/abonnements.module';
import { MailModule } from '../../mail/mail.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Entrepot]),
    EventEmitterModule,
    RolesModule,
    OrganizationsModule,
    ProjetsModule,
    DolibarrModule,
    AbonnementsModule,
    MailModule,
  ],
  controllers: [UsersController, RevendeursController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
