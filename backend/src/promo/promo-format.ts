import type { Lang } from '../i18n/i18n';

/**
 * How a promotion is described to players — in the lobby, on the download page
 * and in refusals — in Brasília time, whatever the server's clock zone.
 */

const TZ = 'America/Sao_Paulo';

/** Weekday and month names in the player's language (dates stay day/month). */
const LOCALE: Record<Lang, string> = { pt: 'pt-BR', en: 'en-US', es: 'es' };

function parts(d: Date, opts: Intl.DateTimeFormatOptions, lang: Lang = 'pt'): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat(LOCALE[lang], { timeZone: TZ, ...opts }).formatToParts(d)) {
    out[p.type] = p.value;
  }
  return out;
}

/** "19:30" */
export function promoTime(d: Date): string {
  const p = parts(d, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.hour}:${p.minute}`;
}

/** "qua 07/10 19:30" — short, for a lobby room name ("Wed 07/10 19:30" in English). */
export function promoWhen(d: Date, lang: Lang = 'pt'): string {
  const p = parts(d, { weekday: 'short', day: '2-digit', month: '2-digit' }, lang);
  return `${p.weekday.replace('.', '')} ${p.day}/${p.month} ${promoTime(d)}`;
}

/** "quarta-feira, 07/10 às 19:30" — for sentences. */
export function promoWhenLong(d: Date, lang: Lang = 'pt'): string {
  const p = parts(d, { weekday: 'long', day: '2-digit', month: '2-digit' }, lang);
  const at = { pt: 'às', en: 'at', es: 'a las' }[lang];
  return `${p.weekday}, ${p.day}/${p.month} ${at} ${promoTime(d)}`;
}

/** "R$ 1.500,00" */
export function brl(cents: bigint): string {
  return `R$ ${(Number(cents) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * The prize, stated exactly as it is paid: one amount when both are equal,
 * otherwise the subscriber condition spelled out — never a bare "R$ 500" that a
 * non-subscriber champion would not receive.
 */
export function promoPrizeLine(
  event: { prizeCents: bigint; prizeSubscriberCents: bigint },
  lang: Lang = 'pt',
): string {
  const same = event.prizeSubscriberCents === event.prizeCents;
  if (lang === 'en') {
    return same
      ? `${brl(event.prizeCents)} prize for the champion`
      : `${brl(event.prizeSubscriberCents)} prize for a subscriber champion (subscription active until the tournament starts) or ${brl(event.prizeCents)} for a non-subscriber`;
  }
  if (lang === 'es') {
    return same
      ? `Premio de ${brl(event.prizeCents)} para el campeón`
      : `Premio de ${brl(event.prizeSubscriberCents)} para el campeón suscriptor (suscripción activa hasta el inicio del torneo) o ${brl(event.prizeCents)} para quien no es suscriptor`;
  }
  if (same) return `Prêmio de ${brl(event.prizeCents)} para o campeão`;
  return (
    `Prêmio de ${brl(event.prizeSubscriberCents)} para o campeão assinante ` +
    `(assinatura ativa até o início do torneio) ou ${brl(event.prizeCents)} para quem não é assinante`
  );
}

/** For text put into a server-rendered page. */
export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
