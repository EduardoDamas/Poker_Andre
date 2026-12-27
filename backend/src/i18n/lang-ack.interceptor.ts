import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Socket } from 'socket.io';
import { map, Observable } from 'rxjs';
import { Lang, langOf, translate } from './i18n';

/** The language the app sent in the socket handshake (`auth.lang`). */
export function socketLang(client: Socket): Lang {
  const auth = client.handshake?.auth as { lang?: string } | undefined;
  return langOf(auth?.lang ?? client.handshake?.headers?.['x-lang']);
}

/**
 * Socket answers in the player's language: an ack `{ ok: false, error }` has
 * its `error` translated for an English or Spanish player.
 */
@Injectable()
export class LangAckInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const lang = socketLang(context.switchToWs().getClient<Socket>());
    return next.handle().pipe(
      map((ack: unknown) => {
        if (lang === 'pt' || !ack || typeof ack !== 'object') return ack;
        const a = ack as { error?: unknown };
        return typeof a.error === 'string' ? { ...a, error: translate(a.error, lang) } : ack;
      }),
    );
  }
}
