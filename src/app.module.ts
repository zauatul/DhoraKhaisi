import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from './users/users.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { EvidenceModule } from './evidence/evidence.module.js';
import { VerificationModule } from './verification/verification.module.js';
import { ResponsesModule } from './responses/responses.module.js';
import { DisputesModule } from './disputes/disputes.module.js';
import { BusinessesModule } from './businesses/businesses.module.js';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: Number(configService.get<string>('DB_PORT') ?? 5432),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),
        autoLoadEntities: true,
        synchronize: true,
      })
    }),

    UsersModule,

    BusinessesModule,

    CategoriesModule,

    ReportsModule,

    EvidenceModule,

    VerificationModule,

    ResponsesModule,

    DisputesModule,

    AuthModule

  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
