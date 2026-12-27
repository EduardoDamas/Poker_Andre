import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { BaseWsExceptionFilter } from '@nestjs/websockets';
import type { Request, Response } from 'express';
import { langOf, translate } from './i18n';

/**
 * HTTP errors in the player's language: an error answer's `message` is
 * translated when the request carries `X-Lang: en|es` (the app sends it).
 * The answer is otherwise what Nest sends for an HttpException — same status,
 * same fields — and Portuguese requests go out exactly as before. Other
 * errors never reach here (Nest's own handler keeps them).
 */
@Catch(HttpException)
export class LangExceptionFilter implements ExceptionFilter {
  private readonly ws = new BaseWsExceptionFilter();

  catch(exception: HttpException, host: ArgumentsHost): void {
    // A socket handler is not an HTTP answer: leave it to Nest's socket handling.
    if (host.getType() !== 'http') return this.ws.catch(exception, host);

    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const lang = langOf(req.headers['x-lang']);
    const status = exception.getStatus();
    const body = exception.getResponse();

    if (typeof body === 'string') {
      res.status(status).json({ statusCode: status, message: translate(body, lang) });
      return;
    }
    const b = body as Record<string, unknown>;
    const message = Array.isArray(b.message)
      ? b.message.map((m) => (typeof m === 'string' ? translate(m, lang) : m))
      : typeof b.message === 'string'
        ? translate(b.message, lang)
        : b.message;
    res.status(status).json({ ...b, message });
  }
}
