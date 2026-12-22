import { registerAs } from '@nestjs/config';

export const appConfig = registerAs('app', () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
}));

export const databaseConfig = registerAs('database', () => ({
  host: process.env.POSTGRES_HOST || 'localhost',
  port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  username: process.env.POSTGRES_USER || 'phaos_admin',
  password: process.env.POSTGRES_PASSWORD || 'admin123**',
  database: process.env.POSTGRES_DB || 'phaos_trace_db',
}));

export const redisConfig = registerAs('redis', () => ({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379', 10),
  password: process.env.REDIS_PASSWORD || undefined,
}));

export const jwtConfig = registerAs('jwt', () => ({
  accessSecret: process.env.JWT_ACCESS_SECRET || 'phaos_access_secret_token_secure_key_2026_trace',
  accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '30m',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'phaos_refresh_secret_token_secure_key_2026_trace',
  refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
}));

export const authConfig = registerAs('auth', () => ({
  cookieSameSite: process.env.AUTH_COOKIE_SAME_SITE || 'lax',
  cookieSecure: process.env.AUTH_COOKIE_SECURE || 'false',
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((origin) => origin.trim()).filter(Boolean),
}));

export const superAdminConfig = registerAs('superAdmin', () => ({
  username: process.env.SUPER_ADMIN_USERNAME || 'superadmin',
  email: process.env.SUPER_ADMIN_EMAIL || 'admin@phaos-trace.org',
  password: process.env.SUPER_ADMIN_PASSWORD || 'PhaosAdmin2026!Secure',
  firstName: process.env.SUPER_ADMIN_FIRSTNAME || 'Phaos',
  lastName: process.env.SUPER_ADMIN_LASTNAME || 'Admin',
}));

export const dolibarrConfig = registerAs('dolibarr', () => ({
  apiUrl: (process.env.DOLIBARR_API_URL || 'http://localhost:8081/api/index.php').replace(/\/+$/, ''),
  apiKey: process.env.DOLIBARR_API_KEY || '',
  warehouseId: process.env.DOLIBARR_WAREHOUSE_ID || '',
  timeout: parseInt(process.env.DOLIBARR_TIMEOUT || '10000', 10),
  maxRetries: parseInt(process.env.DOLIBARR_MAX_RETRIES || '3', 10),
  retryDelayMs: parseInt(process.env.DOLIBARR_RETRY_DELAY_MS || '1000', 10),
}));
