import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { Logger, ValidationPipe, type LogLevel } from '@nestjs/common';

async function bootstrap() {
  const logLevels: LogLevel[] =
    process.env.NODE_ENV === 'production'
      ? ['error', 'warn', 'log']
      : ['error', 'warn', 'log', 'debug', 'verbose'];

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: logLevels,
  });
  // Express 5 defaults to 'simple' query parser which keeps `param[]` literal keys
  // and causes ValidationPipe(whitelist: true) to strip bracket array query params.
  app.set('query parser', 'extended');
  const logger = new Logger('Bootstrap');

  // Prefix all REST API routes with /api/v1
  app.setGlobalPrefix('api/v1');

  // Enable CORS to allow mobile and web clients to connect seamlessly
  app.enableCors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  });

  // Global DTO validation pipe with strict stripping and payload transformation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  logger.log(`Application is running on port: ${port}`);
}

await bootstrap();
