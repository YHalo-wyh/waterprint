import 'reflect-metadata';
import './env';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { AppModule } from './app.module';

export async function createApp() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
    { logger: process.env.NODE_ENV === 'test' ? false : undefined },
  );
  await app.register(cookie);
  app.setGlobalPrefix('api');
  if (process.env.WEB_ORIGIN) app.enableCors({ origin: process.env.WEB_ORIGIN });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  return app;
}

async function bootstrap() {
  const app = await createApp();
  await app.listen(Number(process.env.PORT || 4173), process.env.HOST || '0.0.0.0');
}

if (require.main === module) void bootstrap();
