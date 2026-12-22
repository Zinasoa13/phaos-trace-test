import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { entities } from './entities.js';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('database.host', 'localhost'),
        port: configService.get<number>('database.port', 5432),
        username: configService.get<string>('database.username', 'phaos_admin'),
        password: configService.get<string>('database.password', 'admin123**'),
        database: configService.get<string>('database.database', 'phaos_trace_db'),
        entities: entities,
        synchronize: false, // Strictement désactivé conformément aux exigences
        autoLoadEntities: true,
        logging: configService.get<string>('app.nodeEnv') === 'development' ? ['error', 'warn'] : false,
      }),
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
