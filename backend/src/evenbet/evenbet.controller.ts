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

/** Where a request came from: the first X-Forwarded-For hop (Railway's proxy), else the socket. */
export function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return (first || req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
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
      return { errorCode: EB.INVALID_SIGNATURE, errorDescription: 'Invalid signature' };
    }
    return this.wallet.handle(body ?? {}, config.currency);
  }

  /** Whether the app should show the Evenbeter entry. */
  @Get('status')
  @UseGuards(JwtAuthGuard)
  status(): { enabled: boolean } {
    return { enabled: this.session.enabled() };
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
