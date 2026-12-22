import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { TokenService } from './token.service';
import { JwtStrategy } from './jwt.strategy';
import { UsersModule } from '../users/users.module';
import { RolesModule } from '../roles/roles.module';
import { SessionsModule } from '../sessions/sessions.module';
import { SecurityModule } from '../../../infrastructure/security/security.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from '../../mail/mail.module';
import { User } from '../users/entities/user.entity';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { PasswordResetService } from './password-reset.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>(
          'jwt.accessSecret',
          'phaos_access_secret_token_secure_key_2026_trace',
        ),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: configService.get<string>('jwt.accessExpiresIn', '30m') as any,
        },
      }),
    }),
    ConfigModule,
    UsersModule,
    RolesModule,
    SessionsModule,
    SecurityModule,
    MailModule,
    TypeOrmModule.forFeature([PasswordResetToken, User]),
  ],
  controllers: [AuthController],
  providers: [AuthService, TokenService, JwtStrategy, PasswordResetService],
  exports: [AuthService, TokenService, JwtModule],
})
export class AuthModule {}
