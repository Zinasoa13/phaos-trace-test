import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origins = new Set(configuredOrigins);
  app.enableCors({
    credentials: true,
    origin: (origin, callback) => {
      // Native clients and server-to-server calls do not send Origin.
      if (!origin) return callback(null, true);
      const localDevelopmentOrigin = process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      if (origins.has(origin) || localDevelopmentOrigin) return callback(null, true);
      return callback(new Error('Origin is not allowed by CORS.'), false);
    },
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`🚀 PHAOS TRACE API démarrée avec succès sur http://localhost:${port}`);
}
bootstrap();
