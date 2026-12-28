import { Controller, Get, Header, Headers, NotFoundException, Query, Redirect } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { PLAN_LABEL, PromoService, promoOpensAt } from './promo/promo.service';
import { langSwitcher, pageLang, translatePage } from './download-i18n';
import type { Lang } from './i18n/i18n';
import { escapeHtml, promoPrizeLine, promoTime, promoWhen, promoWhenLong } from './promo/promo-format';

/**
 * Public (no-auth) install/download page for the direct-link APK distribution.
 *   GET /baixar (alias /download) → branded install page.
 * The page's download button links to the GitHub Release asset, so the backend
 * does not serve the (large) APK itself.
 *
 * Resolution mirrors the legal dir: public/ inside the Docker image, or the repo
 * docs/marketing checkout in local dev.
 *
 * The next scheduled promotion is rendered into the page (at <!--PROMO-->), on
 * the server so it shows without JavaScript, with the prize stated as it is paid.
 */
const PLAN_NAME: Record<Lang, Record<string, string>> = {
  pt: {},
  en: { MONTHLY: 'Monthly', QUARTERLY: 'Quarterly', SEMIANNUAL: 'Semiannual', ANNUAL: 'Annual' },
  es: { MONTHLY: 'Mensual', QUARTERLY: 'Trimestral', SEMIANNUAL: 'Semestral', ANNUAL: 'Anual' },
};

/** The promotion card's words (the rest of the page: download-i18n.ts). */
const CARD: Record<
  Lang,
  {
    tagPlan: (plan: string) => string;
    tagFree: string;
    brasilia: string;
    entryPlan: (plan: string, places: number) => string;
    entryFree: (places: number) => string;
    opens: (time: string) => string;
    tables: string;
    result: string;
    seeClassification: string;
  }
> = {
  pt: {
    tagPlan: (p) => `TORNEIO PLANO ${p}`,
    tagFree: 'TORNEIO GRÁTIS',
    brasilia: '(horário de Brasília)',
    entryPlan: (p, n) => `<b>Exclusivo para assinantes do plano ${p}</b> · sem custo de entrada · ${n} vagas`,
    entryFree: (n) => `<b>Entrada grátis</b> · ${n} vagas`,
    opens: (t) => `A sala abre no app às ${t}. As vagas são de quem entrar primeiro — mantenha o app aberto até o início.`,
    tables: 'Mesas de até 10 jogadores; os vencedores de cada mesa disputam a mesa final.',
    result: 'RESULTADO',
    seeClassification: 'Veja a classificação completa →',
  },
  en: {
    tagPlan: (p) => `${p} PLAN TOURNAMENT`,
    tagFree: 'FREE TOURNAMENT',
    brasilia: '(Brasília time)',
    entryPlan: (p, n) => `<b>Exclusive to ${p} plan subscribers</b> · no entry fee · ${n} places`,
    entryFree: (n) => `<b>Free entry</b> · ${n} places`,
    opens: (t) => `The room opens in the app at ${t}. Places go to whoever joins first — keep the app open until the start.`,
    tables: 'Tables of up to 10 players; each table winner plays the final table.',
    result: 'RESULT',
    seeClassification: 'See the full standings →',
  },
  es: {
    tagPlan: (p) => `TORNEO PLAN ${p}`,
    tagFree: 'TORNEO GRATIS',
    brasilia: '(hora de Brasilia)',
    entryPlan: (p, n) => `<b>Exclusivo para suscriptores del plan ${p}</b> · sin costo de entrada · ${n} lugares`,
    entryFree: (n) => `<b>Entrada gratis</b> · ${n} lugares`,
    opens: (t) => `La sala abre en la app a las ${t}. Los lugares son de quien entre primero — mantén la app abierta hasta el inicio.`,
    tables: 'Mesas de hasta 10 jugadores; los ganadores de cada mesa disputan la mesa final.',
    result: 'RESULTADO',
    seeClassification: 'Ver la clasificación completa →',
  },
};

@Controller()
export class DownloadController {
  constructor(private readonly promo: PromoService) {}

  private async promoCard(lang: Lang): Promise<string> {
    const event = (await this.promo.announcedEvents()).find((e) => e.robots === 0); // never a rehearsal
    if (!event) return this.lastResultCard(lang);
    const opens = promoTime(promoOpensAt(event));
    const plan = event.requiredPlan ? PLAN_NAME[lang][event.requiredPlan] ?? PLAN_LABEL[event.requiredPlan] : null;
    const t = CARD[lang];
    return `
  <section class="promo" id="torneio">
    <div class="promo-tag">${plan ? t.tagPlan(plan.toUpperCase()) : t.tagFree}</div>
    <h2>${escapeHtml(event.name)}</h2>
    <p class="promo-when">${promoWhenLong(event.startsAt, lang)} ${t.brasilia}</p>
    <ul>
      <li>${plan ? t.entryPlan(plan, event.maxPlayers) : t.entryFree(event.maxPlayers)}</li>
      <li>${promoPrizeLine(event, lang)}</li>
      <li>${t.opens(opens)}</li>
      <li>${t.tables}</li>
    </ul>
  </section>`;
  }

  private page(): string {
    const candidates = [
      join(__dirname, '..', 'public', 'install.html'),
      join(__dirname, '..', '..', 'docs', 'marketing', 'install.html'),
    ];
    const file = candidates.find((f) => existsSync(f));
    if (!file) throw new NotFoundException('Página indisponível.');
    return readFileSync(file, 'utf8');
  }

  /** After a tournament (for a week): a link to its classification. */
  private async lastResultCard(lang: Lang): Promise<string> {
    const last = await this.promo.latestClassified();
    if (!last || Date.now() - last.startsAt.getTime() > 7 * 86_400_000) return '';
    return `
  <section class="promo" id="torneio">
    <div class="promo-tag">${CARD[lang].result}</div>
    <h2>${escapeHtml(last.name)} · ${promoWhen(last.startsAt, lang)}</h2>
    <p class="promo-when"><a href="/classificacao/${last.id}" style="color:var(--gold)">${CARD[lang].seeClassification}</a></p>
  </section>`;
  }

  /** The page in [lang], with the language links under the header. */
  private async render(lang: Lang): Promise<string> {
    const html = this.page()
      .replace('<!--PROMO-->', await this.promoCard(lang))
      .replace('</header>', `${langSwitcher(lang)}\n</header>`);
    // The legal pages open in the language chosen here, not the browser's.
    return translatePage(html, lang).replace(/href="\/legal\/([a-z-]+)"/g, `href="/legal/$1?lang=${lang}"`);
  }

  /** The bare site address (people trim the link when sharing it) opens the download page. */
  @Get()
  @Redirect('/baixar', 302)
  root(): void {}

  @Get('baixar')
  @Header('Content-Type', 'text/html; charset=utf-8')
  baixar(@Query('lang') q?: string, @Headers('accept-language') al?: string): Promise<string> {
    return this.render(pageLang(q, al));
  }

  @Get('download')
  @Header('Content-Type', 'text/html; charset=utf-8')
  download(@Query('lang') q?: string, @Headers('accept-language') al?: string): Promise<string> {
    return this.render(pageLang(q, al));
  }
}
