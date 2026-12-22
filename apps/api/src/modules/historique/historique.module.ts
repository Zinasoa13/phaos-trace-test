import { Module } from '@nestjs/common';
import { UsersModule } from '../identity/users/users.module';
import { HistoriqueController } from './historique.controller';
import { HistoriqueService } from './historique.service';

@Module({
  imports: [UsersModule],
  controllers: [HistoriqueController],
  providers: [HistoriqueService],
  exports: [HistoriqueService],
})
export class HistoriqueModule {}
