import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WalletModule } from '../wallet/wallet.module';
import { ResponsibleModule } from '../responsible/responsible.module';
import { EvenbetController } from './evenbet.controller';
import { EvenbetSessionService } from './evenbet-session.service';
import { EvenbetWalletService } from './evenbet-wallet.service';

/** Evenbeter poker (partner): session links and the Seamless Wallet callbacks. */
@Module({
  imports: [AuthModule, WalletModule, ResponsibleModule],
  controllers: [EvenbetController],
  providers: [EvenbetWalletService, EvenbetSessionService],
})
export class EvenbetModule {}
