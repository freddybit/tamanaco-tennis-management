import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const logger: Logger = new Logger('Bootstrap');
  const app: any = await NestFactory.create(AppModule);

  app.enableCors({
    origin: 'http://localhost:4200',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    exposedHeaders: ['Content-Disposition'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 3000);

  logger.log(`------------------------------------------------------------------------`);
  logger.log(`------------------- SERVIDOR INICIADO CON ÉXITO -------------------`);
  logger.log(`------------------------------------------------------------------------`);
  logger.log(`- Port: ${process.env.PORT ?? 3000}`);
  logger.log(`- Local url: http://localhost:${process.env.PORT ?? 3000}`);
  logger.log(`- By: Freddy Alejandro Fernández Tovar`);

}
bootstrap();
