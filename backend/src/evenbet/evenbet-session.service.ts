import { BadGatewayException, ForbiddenException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { isBlocked } from '../auth/user-status';
import { PlayerLimitService } from '../responsible/player-limit.service';
import type { Lang } from '../i18n/i18n';
import { evenbetConfig, lobbyOpenFor, requestSignature } from './evenbet-config';

/**
 * Opens Evenbeter's lobby for a logged-in player: we ask their API for a
 * session (signed with the Secret Key) and hand the app the link it returns.
 * The player is identified there by our user id; nick = their CAPA name in
 * the characters their API allows (see evenbetNick).
 */
@Injectable()
export class EvenbetSessionService {
  private readonly logger = new Logger('EvenbetSession');

  constructor(
    private readonly prisma: PrismaService,
    private readonly limits: PlayerLimitService,
  ) {}

  enabled(userId: string): boolean {
    return lobbyOpenFor(userId);
  }

  async open(userId: string, lang: Lang, platform: 'web' | 'app' = 'web'): Promise<{ url: string }> {
    const config = evenbetConfig();
    if (!config || !lobbyOpenFor(userId)) throw new ServiceUnavailableException('Pôquer ao vivo indisponível no momento.');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || isBlocked(user)) throw new ForbiddenException('Conta bloqueada.');
    if (await this.limits.isSelfExcluded(userId)) {
      throw new ForbiddenException('Você está em autoexclusão. Jogos a dinheiro estão bloqueados.');
    }

    const base = {
      userId,
      // Their names: "external" for the browser, "internal" inside an app.
      authType: platform === 'app' ? 'internal' : 'external',
      lang,
      currency: config.currency,
    };
    const url = `${config.apiUrl}/api/web/v2/app/users/${encodeURIComponent(userId)}/session?clientId=${encodeURIComponent(config.clientId)}`;

    // Their nick must be plain letters/digits/_.- and unique on their side
    // (staging, 2026-12-28: "Invalid characters are used" for spaces/accents,
    // "Display name already exists" for a taken one) — so a taken name is
    // retried once with a short piece of our id.
    const nick = evenbetNick(user.displayName);
    for (const candidate of [nick, nickWithSuffix(nick, userId)]) {
      const params: Record<string, string> = { ...base, nick: candidate };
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
      if (link) return { url: link };
      if (res.status === 422 && /already exists/i.test(text)) continue;
      this.logger.error(`session refused (HTTP ${res.status}): ${text.slice(0, 300)}`);
      throw new BadGatewayException('Pôquer ao vivo indisponível no momento.');
    }
    this.logger.error(`session refused: nick taken (${nick})`);
    throw new BadGatewayException('Pôquer ao vivo indisponível no momento.');
  }
}

/** Longest nick we send (they accepted 31 on staging; kept short for the table). */
const NICK_MAX = 20;

/**
 * A CAPA name in the form their API accepts: accents dropped, spaces as "_",
 * only letters, digits, "_", "-" and "."; "Jogador" when nothing is left.
 *   "João da Silva" → "Joao_da_Silva"
 */
export function evenbetNick(name: string): string {
  const nick = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_.-]/g, '')
    .replace(/_{2,}/g, '_')
    .replace(/^[_.-]+|[_.-]+$/g, '')
    .slice(0, NICK_MAX)
    .replace(/[_.-]+$/, '');
  return nick || 'Jogador';
}

/** The same nick plus 6 characters of our user id, within the length limit. */
export function nickWithSuffix(nick: string, userId: string): string {
  const tag = userId.replace(/[^A-Za-z0-9]/g, '').slice(0, 6);
  return `${nick.slice(0, NICK_MAX - tag.length - 1)}_${tag}`;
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
