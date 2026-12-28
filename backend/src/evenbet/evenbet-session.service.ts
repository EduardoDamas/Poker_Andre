import { BadGatewayException, ForbiddenException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isBlocked } from '../auth/user-status';
import { PlayerLimitService } from '../responsible/player-limit.service';
import type { Lang } from '../i18n/i18n';
import { evenbetConfig, requestSignature } from './evenbet-config';

/**
 * Opens Evenbeter's lobby for a logged-in player: we ask their API for a
 * session (signed with the Secret Key) and hand the app the link it returns.
 * The player is identified there by our user id; nick = their CAPA name.
 */
@Injectable()
export class EvenbetSessionService {
  private readonly logger = new Logger('EvenbetSession');

  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: PlayerLimitService,
  ) {}

  enabled(): boolean {
    return evenbetConfig() != null;
  }

  async open(userId: string, lang: Lang, platform: 'web' | 'app' = 'web'): Promise<{ url: string }> {
    const config = evenbetConfig();
    if (!config) throw new ServiceUnavailableException('Pôquer ao vivo indisponível no momento.');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || isBlocked(user)) throw new ForbiddenException('Conta bloqueada.');
    if (await this.limits.isSelfExcluded(userId)) {
      throw new ForbiddenException('Você está em autoexclusão. Jogos a dinheiro estão bloqueados.');
    }

    const params: Record<string, string> = {
      userId,
      nick: user.displayName,
      // Their names: "external" for the browser, "internal" inside an app.
      authType: platform === 'app' ? 'internal' : 'external',
      lang,
      currency: config.currency,
    };
    const url = `${config.apiUrl}/api/web/v2/app/users/${encodeURIComponent(userId)}/session?clientId=${encodeURIComponent(config.clientId)}`;

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/vnd.api+json',
          sign: requestSignature(params, config.secretKey),
        },
        body: new URLSearchParams(params).toString(),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      this.logger.error(`session request failed: ${(e as Error).message}`);
      throw new BadGatewayException('Pôquer ao vivo indisponível no momento.');
    }
    const text = await res.text();
    const link = res.ok ? redirectUrlIn(safeJson(text)) : null;
    if (!link) {
      this.logger.error(`session refused (HTTP ${res.status}): ${text.slice(0, 300)}`);
      throw new BadGatewayException('Pôquer ao vivo indisponível no momento.');
    }
    return { url: link };
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The lobby link, wherever their answer puts it ("redirect-url" or redirectUrl). */
export function redirectUrlIn(body: unknown, depth = 0): string | null {
  if (!body || typeof body !== 'object' || depth > 5) return null;
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (/^redirect[-_]?url$/i.test(k) && typeof v === 'string' && /^https?:\/\//.test(v)) return v;
  }
  for (const v of Object.values(body as Record<string, unknown>)) {
    const found = redirectUrlIn(v, depth + 1);
    if (found) return found;
  }
  return null;
}
