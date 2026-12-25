import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { StringValue } from 'ms';
import { SharedModule } from '../shared/shared.module';
import { AuthController } from './controllers/auth.controller';
import { AuthRepository } from './repositories/auth.repository';
import { AuthService } from './services/auth.service';
import { AuthBootstrapService } from './services/auth-bootstrap.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';

@Module({
  imports: [
    SharedModule,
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
  controllers: [AuthController],
  providers: [
    AuthRepository,
    AuthService,
    AuthBootstrapService,
    JwtAuthGuard,
    PermissionsGuard,
  ],
  exports: [AuthService, AuthRepository, JwtModule, JwtAuthGuard, PermissionsGuard],
})
export class AuthModule {}
