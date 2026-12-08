import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { ConfigService } from '@nestjs/config';
import { Logger, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);

  app.use(cookieParser());

  app.enableCors({
    origin: new URL(  configService.getOrThrow<string>('FRONTEND_URL')).origin,
    Credential: true,  
  })

  app.useGlobalPipes(
      new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
      }),
  );

  // API prefix
  app.setGlobalPrefix('api/v1');

  const port = Number(
      configService.get('PORT', '3001'),
  );

  await app.listen(port);

  Logger.log(
      `Server is running on http://localhost:${port}/api/v1`,
      'Bootstrap',
  );

  //await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
