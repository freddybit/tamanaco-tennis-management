import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { StringValue } from 'ms';
import { SharedModule } from '../shared/shared.module';
import { Player } from '../players/entities/player.entity';
import { AuthController } from './controllers/auth.controller';
import { AccountsController } from './controllers/accounts.controller';
import { AuthRepository } from './repositories/auth.repository';
import { AuthService } from './services/auth.service';
import { AuthBootstrapService } from './services/auth-bootstrap.service';
import { AccountsService } from './services/accounts.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';

@Module({
  imports: [
    SharedModule,
    TypeOrmModule.forFeature([Player]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET')?.trim();
        if (!secret) {
          throw new Error(
            'JWT_SECRET environment variable is required to initialize AuthModule',
          );
        }
        const expiresIn =
          configService.get<string>('JWT_EXPIRES_IN')?.trim() || '8h';
        return {
          secret,
          signOptions: {
            expiresIn: expiresIn as StringValue,
          },
        };
      },
    }),
  ],
  controllers: [AuthController, AccountsController],
  providers: [
    AuthRepository,
    AuthService,
    AuthBootstrapService,
    AccountsService,
    JwtAuthGuard,
    PermissionsGuard,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
  ],
  exports: [
    AuthService,
    AccountsService,
    AuthRepository,
    JwtModule,
    JwtAuthGuard,
    PermissionsGuard,
  ],
})
export class AuthModule {}
