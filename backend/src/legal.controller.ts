import { Controller, Get, Header, Headers, NotFoundException, Query } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { pageLang } from './download-i18n';
import { Lang } from './i18n/i18n';

/**
 * Public (no-auth) hosting of the finalized legal documents, so the Play Store
 * privacy-policy URL and the in-app links resolve to a real page.
 *   GET /legal/privacidade        → Política de Privacidade
 *   GET /legal/termos             → Termos de Uso
 *   GET /legal/regulamento        → Regulamento dos Torneios
 *   GET /legal/exclusao-de-conta  → Exclusão de conta e dados (exigido pelo Google Play)
 *
 * Languages (client, 2026-12-28): English and Spanish translations live in
 * `en/` and `es/` next to the Portuguese originals, which prevail. The page
 * follows `?lang=`, else the browser's language; a missing translation falls
 * back to Portuguese. Links at the top switch language.
 *
 * Resolution order (first existing dir wins):
 *   1. LEGAL_DIR env override
 *   2. backend/legal — bundled inside the Docker image (dist/.. → backend root)
 *   3. repo docs/legal/final — local dev checkout (dist/../.. → repo root)
 */
@Controller('legal')
export class LegalController {
  private readonly dir = this.resolveDir();

  private resolveDir(): string {
    const candidates = [
      process.env.LEGAL_DIR,
      join(__dirname, '..', 'legal'),
      join(__dirname, '..', '..', 'docs', 'legal', 'final'),
    ].filter((d): d is string => !!d);
    return candidates.find((d) => existsSync(d)) ?? candidates[candidates.length - 1];
  }

  private serve(file: string, q: string | undefined, acceptLanguage: string | undefined): string {
    const lang = pageLang(q, acceptLanguage);
    const translated = lang === 'pt' ? null : join(this.dir, lang, file);
    const path = translated && existsSync(translated) ? translated : join(this.dir, file);
    try {
      return withLangLinks(readFileSync(path, 'utf8'), path === translated ? lang : 'pt');
    } catch {
      throw new NotFoundException('Documento indisponível.');
    }
  }

  @Get('privacidade')
  @Header('Content-Type', 'text/html; charset=utf-8')
  privacidade(@Query('lang') q?: string, @Headers('accept-language') al?: string): string {
    return this.serve('POLITICA_DE_PRIVACIDADE.html', q, al);
  }

  @Get('termos')
  @Header('Content-Type', 'text/html; charset=utf-8')
  termos(@Query('lang') q?: string, @Headers('accept-language') al?: string): string {
    return this.serve('TERMOS_DE_USO.html', q, al);
  }

  @Get('regulamento')
  @Header('Content-Type', 'text/html; charset=utf-8')
  regulamento(@Query('lang') q?: string, @Headers('accept-language') al?: string): string {
    return this.serve('REGULAMENTO_DOS_TORNEIOS.html', q, al);
  }

  /** Account/data deletion instructions — required by Google Play Data safety. */
  @Get('exclusao-de-conta')
  @Header('Content-Type', 'text/html; charset=utf-8')
  exclusaoDeConta(@Query('lang') q?: string, @Headers('accept-language') al?: string): string {
    return this.serve('EXCLUSAO_DE_CONTA.html', q, al);
  }
}

/** "PT · EN · ES" links at the top of the page (hidden when printing); the shown one bold. */
export function withLangLinks(html: string, shown: Lang): string {
  const link = (l: Lang) =>
    l === shown ? `<b>${l.toUpperCase()}</b>` : `<a href="?lang=${l}">${l.toUpperCase()}</a>`;
  const bar =
    `<nav class="lang-links" style="text-align:right;font-size:10pt;margin-bottom:8pt">` +
    `${link('pt')} · ${link('en')} · ${link('es')}</nav>` +
    `<style>@media print { .lang-links { display: none; } }</style>`;
  return html.replace(/<body([^>]*)>/i, (m) => `${m}\n${bar}`);
}
