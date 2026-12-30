import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Logger,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, JwtPayload } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { langOf } from '../i18n/i18n';
import { evenbetConfig, validCallbackSignature } from './evenbet-config';
import { EB, EvenbetWalletService, WalletAnswer } from './evenbet-wallet.service';
import { EvenbetSessionService } from './evenbet-session.service';

/**
 * Where a request came from. Railway's edge overwrites X-Real-IP with the address it saw, so
 * that header can't be forged by the caller; X-Forwarded-For can carry a client-sent value, so
 * it's only a fallback (local runs, tests), then the socket.
 */
export function clientIp(req: Request): string {
  const one = (h: string | string[] | undefined) => (Array.isArray(h) ? h[0] : h)?.trim();
  const real = one(req.headers['x-real-ip']);
  const fwd = one(req.headers['x-forwarded-for'])?.split(',')[0]?.trim();
  return (real || fwd || req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
}

@Controller('evenbet')
export class EvenbetController {
  private readonly logger = new Logger('Evenbet');

  constructor(
    private readonly wallet: EvenbetWalletService,
    private readonly session: EvenbetSessionService,
  ) {}

  /**
   * Their Seamless Wallet callbacks (our CALLBACK_URL). Always HTTP 200 with
   * an errorCode — except a server fault, answered 5xx so they retry.
   */
  @Post('wallet')
  @HttpCode(200)
  async callback(
    @Req() req: RawBodyRequest<Request>,
    @Headers('sign') sign: string | undefined,
    @Body() body: Record<string, unknown>,
  ): Promise<WalletAnswer> {
    const config = evenbetConfig();
    if (!config) throw new NotFoundException();

    if (config.allowedIps.length && !config.allowedIps.includes(clientIp(req))) {
      this.logger.warn(`callback refused from ${clientIp(req)}`);
      throw new ForbiddenException();
    }
    if (!req.rawBody || !validCallbackSignature(req.rawBody, sign, config.seamlessKey)) {
      this.logger.warn(
        `${String(body?.method ?? '?')} ${String(body?.transactionId ?? '')}: Invalid signature (${
          !req.rawBody ? 'no raw body' : sign ? 'sign does not match the body' : 'no sign header'
        }; Content-Type ${req.headers['content-type'] ?? 'none'})`,
      );
      return { errorCode: EB.INVALID_SIGNATURE, errorDescription: 'Invalid signature' };
    }
    return this.wallet.handle(body ?? {}, config.currency);
  }

  /** Whether the app should show the Evenbeter entry. */
  @Get('status')
  @UseGuards(JwtAuthGuard)
  status(@CurrentUser() user: JwtPayload): { enabled: boolean } {
    return { enabled: this.session.enabled(user.sub) };
  }

  /** A link into their lobby for this player. */
  @Post('session')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  open(
    @CurrentUser() user: JwtPayload,
    @Headers('x-lang') lang: string | undefined,
    @Body() body: Record<string, unknown>,
  ): Promise<{ url: string }> {
    return this.session.open(user.sub, langOf(lang), body?.platform === 'app' ? 'app' : 'web');
  }
}
