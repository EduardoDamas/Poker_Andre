import { readFileSync } from 'fs';
import { join } from 'path';
import { EXACT_MESSAGES, langOf, translate } from './i18n';
import { INSTALL_PAGE_PHRASES, langSwitcher, pageLang, translatePage } from '../download-i18n';
import { promoPrizeLine, promoWhen, promoWhenLong } from '../promo/promo-format';

describe('player messages in three languages', () => {
  it('reads the language from X-Lang, Portuguese by default', () => {
    expect(langOf('en')).toBe('en');
    expect(langOf('ES')).toBe('es');
    expect(langOf('en-US')).toBe('en');
    expect(langOf(['es'])).toBe('es');
    expect(langOf('pt')).toBe('pt');
    expect(langOf('fr')).toBe('pt');
    expect(langOf(undefined)).toBe('pt');
  });

  it('leaves Portuguese (and the admin panel, which sends no header) untouched', () => {
    expect(translate('Telefone ou senha inválidos.', 'pt')).toBe('Telefone ou senha inválidos.');
  });

  it('translates exact messages', () => {
    expect(translate('Telefone ou senha inválidos.', 'en')).toBe('Invalid phone or password.');
    expect(translate('Telefone ou senha inválidos.', 'es')).toBe('Teléfono o contraseña inválidos.');
    expect(translate('Phone not registered.', 'es')).toBe('Teléfono no registrado.');
  });

  it('has an English and a Spanish text for every entry', () => {
    for (const [pt, { en, es }] of Object.entries(EXACT_MESSAGES)) {
      expect(`${pt} → ${en.trim()}`).not.toBe(`${pt} → `);
      expect(`${pt} → ${es.trim()}`).not.toBe(`${pt} → `);
    }
  });

  it('translates messages with values inside', () => {
    expect(translate('Limite diário de R$ 100,00 atingido. Disponível agora: R$ 20,00.', 'en')).toBe(
      'Daily limit of R$ 100,00 reached. Available now: R$ 20,00.',
    );
    expect(translate('Limite mensal de R$ 100,00 atingido. Disponível agora: R$ 0,00.', 'es')).toBe(
      'Límite mensual de R$ 100,00 alcanzado. Disponible ahora: R$ 0,00.',
    );
    expect(translate('Conta bloqueada: fraude', 'en')).toBe('Account blocked: fraude');
    expect(
      translate(
        'Este torneio é exclusivo para assinantes do plano Anual. Assine o plano Anual em Assinaturas; depois que a assinatura for liberada, você já pode entrar.',
        'en',
      ),
    ).toContain('exclusive to Annual plan subscribers');
    expect(
      translate('A sala do torneio abre às 19:00 e o torneio começa quarta-feira, 07/10 às 19:30. Volte nesse horário!', 'es'),
    ).toBe(
      'La sala del torneo abre a las 19:00 y el torneo empieza el miércoles 07/10 a las 19:30 (hora de Brasilia). ¡Vuelve a esa hora!',
    );
    expect(translate('Roleta diária: Nada', 'en')).toBe('Daily wheel: Nothing');
    expect(translate('Sequência de 30 dias', 'es')).toBe('Racha de 30 días');
  });

  it('sends an unknown message as written rather than blank', () => {
    expect(translate('Mensagem nova sem tradução.', 'en')).toBe('Mensagem nova sem tradução.');
  });
});

describe('promotion dates and prizes per language', () => {
  const wed = new Date('2026-10-07T22:30:00Z'); // 19:30 in Brasília

  it('names the weekday in the player language, day/month order kept', () => {
    expect(promoWhen(wed)).toBe('qua 07/10 19:30');
    expect(promoWhen(wed, 'en')).toBe('Wed 07/10 19:30');
    expect(promoWhenLong(wed, 'es')).toBe('miércoles, 07/10 a las 19:30');
    expect(promoWhenLong(wed, 'en')).toBe('Wednesday, 07/10 at 19:30');
  });

  it('states the prize as it is paid in every language', () => {
    const e = { prizeCents: 25000n, prizeSubscriberCents: 50000n };
    expect(promoPrizeLine(e, 'en')).toContain('for a subscriber champion');
    expect(promoPrizeLine(e, 'es')).toContain('para quien no es suscriptor');
    expect(promoPrizeLine({ prizeCents: 1n, prizeSubscriberCents: 1n })).toContain('para o campeão');
  });
});

describe('download page in three languages', () => {
  const copies = [
    join(__dirname, '..', '..', 'public', 'install.html'),
    join(__dirname, '..', '..', '..', 'docs', 'marketing', 'install.html'),
  ].map((f) => readFileSync(f, 'utf8'));

  it('finds every Portuguese phrase in the page (so an edit cannot leave half a page untranslated)', () => {
    for (const html of copies) {
      for (const [pt] of INSTALL_PAGE_PHRASES) expect(html).toContain(pt);
    }
  });

  it('swaps the phrases for English and Spanish', () => {
    const en = translatePage(copies[0], 'en');
    expect(en).toContain('<html lang="en">');
    expect(en).toContain('Download CAPA CONTEST for Android');
    for (const [pt] of INSTALL_PAGE_PHRASES) expect(en).not.toContain(pt);
    expect(translatePage(copies[0], 'es')).toContain('Descarga CAPA CONTEST para Android');
    expect(translatePage(copies[0], 'pt')).toBe(copies[0]);
  });

  it('picks ?lang first, then the browser language', () => {
    expect(pageLang('es', 'en-US,en;q=0.9')).toBe('es');
    expect(pageLang(undefined, 'en-US,en;q=0.9')).toBe('en');
    expect(pageLang(undefined, 'pt-BR,pt;q=0.9')).toBe('pt');
    expect(pageLang(undefined, undefined)).toBe('pt');
  });

  it('links the other two languages', () => {
    const s = langSwitcher('en');
    expect(s).toContain('href="?lang=pt"');
    expect(s).toContain('href="?lang=es"');
    expect(s).not.toContain('href="?lang=en"');
  });
});
