import { plainToInstance, Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, validateSync } from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  POSTGRES_HOST = 'localhost';

  @Type(() => Number)
  @IsNumber()
  POSTGRES_PORT = 5432;

  @IsString()
  POSTGRES_USER = 'phaos_admin';

  @IsString()
  POSTGRES_PASSWORD = 'admin123**';

  @IsString()
  POSTGRES_DB = 'phaos_trace_db';

  @IsString()
  REDIS_HOST = 'localhost';

  @Type(() => Number)
  @IsNumber()
  REDIS_PORT = 6379;

  @IsString()
  @IsOptional()
  REDIS_PASSWORD?: string;

  @IsString()
  JWT_ACCESS_SECRET = 'phaos_access_secret_token_secure_key_2026_trace';

  @IsString()
  JWT_ACCESS_EXPIRES_IN = '30m';

  @IsString()
  JWT_REFRESH_SECRET = 'phaos_refresh_secret_token_secure_key_2026_trace';

  @IsString()
  JWT_REFRESH_EXPIRES_IN = '7d';

  @IsString()
  @IsOptional()
  CORS_ORIGINS = '';

  @IsString()
  @IsOptional()
  AUTH_COOKIE_SAME_SITE = 'lax';

  @IsString()
  @IsOptional()
  AUTH_COOKIE_SECURE = 'false';

  @IsString()
  SUPER_ADMIN_USERNAME = 'superadmin';

  @IsString()
  SUPER_ADMIN_EMAIL = 'admin@phaos-trace.org';

  @IsString()
  SUPER_ADMIN_PASSWORD = 'PhaosAdmin2026!Secure';
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, { skipMissingProperties: false });

  if (errors.length > 0) {
    throw new Error(`Erreur de validation de la configuration : ${errors.toString()}`);
  }

  if (validatedConfig.NODE_ENV === Environment.Production) {
    const defaults = new EnvironmentVariables();
    const accessSecret = String(config.JWT_ACCESS_SECRET ?? '');
    const refreshSecret = String(config.JWT_REFRESH_SECRET ?? '');
    const superAdminPassword = String(config.SUPER_ADMIN_PASSWORD ?? '');
    const databasePassword = String(config.POSTGRES_PASSWORD ?? '');
    const corsOrigins = String(config.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
    const cookieSameSite = String(config.AUTH_COOKIE_SAME_SITE ?? 'lax').toLowerCase();
    const invalidJwtSecrets = accessSecret.length < 32 || refreshSecret.length < 32 ||
      accessSecret === defaults.JWT_ACCESS_SECRET || refreshSecret === defaults.JWT_REFRESH_SECRET ||
      accessSecret === refreshSecret;
    const invalidCredentials = superAdminPassword.length < 16 ||
      superAdminPassword === defaults.SUPER_ADMIN_PASSWORD ||
      !databasePassword || databasePassword === defaults.POSTGRES_PASSWORD;

    const invalidBrowserSessionConfig = corsOrigins.length === 0 ||
      !['lax', 'strict', 'none'].includes(cookieSameSite) ||
      (cookieSameSite === 'none' && String(config.AUTH_COOKIE_SECURE ?? '').toLowerCase() !== 'true');

    if (invalidJwtSecrets || invalidCredentials || invalidBrowserSessionConfig) {
      throw new Error('La production exige des secrets JWT distincts, des identifiants non définis par défaut, des origines CORS explicites et un cookie de session sécurisé.');
    }
  }
  return validatedConfig;
}
