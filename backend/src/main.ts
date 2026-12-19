// import { NestFactory } from '@nestjs/core';
// import { ValidationPipe, VersioningType } from '@nestjs/common';
// import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
// import helmet from 'helmet';
// import { AppModule } from './app.module';

// async function bootstrap() {
//   const app = await NestFactory.create(AppModule);

//   app.use(helmet());
//   app.enableCors({
//     origin: process.env.CORS_ORIGIN?.split(',') ?? '*',
//     credentials: true,
//   });

//   app.setGlobalPrefix('api');
//   app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

//   app.useGlobalPipes(
//     new ValidationPipe({
//       whitelist: true,
//       forbidNonWhitelisted: true,
//       transform: true,
//     }),
//   );

//   const config = new DocumentBuilder()
//     .setTitle('LegalOps API')
//     .setDescription('Legal Opinion SaaS – REST API')
//     .setVersion('1.0')
//     .addBearerAuth()
//     .build();
//   SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));

//   await app.listen(process.env.PORT ?? 3000);
//   console.log(`LegalOps API running on port ${process.env.PORT ?? 3000}`);
// }
// bootstrap();




// import { NestFactory } from '@nestjs/core';
// import { ValidationPipe, VersioningType } from '@nestjs/common';
// import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
// import helmet from 'helmet';
// import { AppModule } from './app.module';

// async function bootstrap() {
//   const app = await NestFactory.create(AppModule);

//   // Security headers
//   app.use(helmet());

//   // CORS configuration
//   const allowedOrigins = (
//     process.env.CORS_ORIGIN ?? 'http://localhost:5173'
//   )
//     .split(',')
//     .map((origin) => origin.trim());

//   app.enableCors({
//     origin: allowedOrigins,
//     credentials: true,
//     methods: [
//       'GET',
//       'POST',
//       'PUT',
//       'PATCH',
//       'DELETE',
//       'OPTIONS',
//     ],
//     allowedHeaders: [
//       'Content-Type',
//       'Authorization',
//       'Accept',
//     ],
//   });

//   // API global prefix
//   app.setGlobalPrefix('api');

//   // API versioning
//   app.enableVersioning({
//     type: VersioningType.URI,
//     defaultVersion: '1',
//   });

//   // Global validation
//   app.useGlobalPipes(
//     new ValidationPipe({
//       whitelist: true,
//       forbidNonWhitelisted: true,
//       transform: true,
//     }),
//   );

//   // Swagger configuration
//   const config = new DocumentBuilder()
//     .setTitle('LegalOps API')
//     .setDescription('Legal Opinion SaaS – REST API')
//     .setVersion('1.0')
//     .addBearerAuth()
//     .build();

//   const document = SwaggerModule.createDocument(app, config);

//   SwaggerModule.setup('api/docs', app, document);

//   // Start backend server
//   const port = process.env.PORT ?? 3000;

//   await app.listen(port);

//   console.log(`LegalOps API running on port ${port}`);
//   console.log('Allowed CORS origins:', allowedOrigins);
// }

// bootstrap();






import { NestFactory } from '@nestjs/core';
import {
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';

import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';

import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Security headers
  app.use(helmet());

  // CORS configuration
  const allowedOrigins = (
    process.env.CORS_ORIGIN ??
    'http://localhost:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests without Origin header
      // (e.g. server-to-server and health checks)
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.warn(`Blocked CORS origin: ${origin}`);
        callback(new Error('Not allowed by CORS'));
      }
    },

    credentials: true,

    methods: [
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
      'OPTIONS',
    ],

    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
    ],
  });

  // API global prefix
  app.setGlobalPrefix('api');

  // API versioning
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger configuration
  const config = new DocumentBuilder()
    .setTitle('LegalOps API')
    .setDescription('Legal Opinion SaaS – REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(
    app,
    config,
  );

  SwaggerModule.setup('api/docs', app, document);

  // Start backend server
  const port = Number(process.env.PORT) || 3000;

  await app.listen(port);

  console.log(`LegalOps API running on port ${port}`);
  console.log('Allowed CORS origins:', allowedOrigins);
}

bootstrap();
