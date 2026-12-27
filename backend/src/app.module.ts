import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { LangExceptionFilter } from './i18n/lang.filter';
import { PrismaModule } from './prisma/prisma.module';
import { WalletModule } from './wallet/wallet.module';
import { WalletHttpModule } from './wallet/wallet-http.module';
import { AuthModule } from './auth/auth.module';
import { RealtimeModule } from './realtime/realtime.module';
import { AdminModule } from './admin/admin.module';
import { TablesModule } from './tables/tables.module';
import { TournamentModule } from './tournament/tournament.module';
import { PaymentsModule } from './payments/payments.module';
import { PointsModule } from './points/points.module';
import { RankingsModule } from './rankings/rankings.module';
import { ResponsibleModule } from './responsible/responsible.module';
import { ResponsibleHttpModule } from './responsible/responsible-http.module';
import { EvenbetModule } from './evenbet/evenbet.module';
import { PromoModule } from './promo/promo.module';
import { HealthController } from './health.controller';
import { DownloadController } from './download.controller';
import { LegalController } from './legal.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    WalletModule,
    WalletHttpModule,
    AuthModule,
    RealtimeModule,
    AdminModule,
    TablesModule,
    TournamentModule,
    PaymentsModule,
    PointsModule,
    RankingsModule,
    ResponsibleModule,
    ResponsibleHttpModule,
    EvenbetModule,
    PromoModule,
  ],
  controllers: [HealthController, DownloadController, LegalController],
  providers: [
    // Same validation everywhere (prod and e2e tests) — strips unknown fields,
    // transforms payloads, rejects extras.
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    },
    // Error messages in the player's language (X-Lang from the app).
    { provide: APP_FILTER, useClass: LangExceptionFilter },
  ],
})
export class AppModule {}
