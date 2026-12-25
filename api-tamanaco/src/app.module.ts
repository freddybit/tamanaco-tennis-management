import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlayersModule } from './players/players.module';
import { SharedModule } from './shared/shared.module';
import { TournamentsModule } from './tournaments/tournaments.module';
import { TennisCategoriesModule } from './tennis-categories/tennis-categories.module';
import { PaymentsModule } from './payments/payments.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PlayersModule,
    SharedModule,
    AuthModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbUrl = configService.get<string>('DATABASE_URL') ?? '';
        let isLocal = false;
        try {
          const hostname = new URL(dbUrl).hostname.toLowerCase();
          isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
        } catch {
          isLocal = false;
        }
        return {
          type: 'postgres',
          url: dbUrl,
          ssl: isLocal ? false : { rejectUnauthorized: false },
          autoLoadEntities: true,
          synchronize: false,
        };
      },
    }),
    TournamentsModule,
    TennisCategoriesModule,
    PaymentsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
