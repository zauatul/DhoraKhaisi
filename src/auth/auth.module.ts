import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '../users/users.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthCookieService } from './auth-cookie.service';
import { AuthMailService } from './auth-mail.service';
import { JwtStrategy } from '../common/strategies/jwt.strategy';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from '../common/gaurds/jwt-auth.guadr';
import { RolesGuard } from '../common/gaurds/roles.guard';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountActionToken } from './entities/account-action-token.entity';
import { RefreshSession } from './entities/refresh-session.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AccountActionToken, RefreshSession]),
    UsersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '1d',
        }
      })
    })
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthCookieService,
    AuthMailService,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    // {
    //   provide: APP_GUARD,
    //   useClass: JwtAuthGuard
    // },
    // {
    //   provide: APP_GUARD,
    //   useClass: RolesGuard
    // }
  ],
  exports: [AuthService],
})
export class AuthModule {}
