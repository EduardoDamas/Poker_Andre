import { createHash } from 'crypto';
import {
  callbackSignature,
  evenbetConfig,
  lobbyOpenFor,
  requestSignature,
  validCallbackSignature,
} from './evenbet-config';
import { evenbetNick, nickWithSuffix, redirectUrlIn } from './evenbet-session.service';
import { clientIp } from './evenbet.controller';
import { moneyProblem } from './evenbet-wallet.service';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('Evenbeter settings and signatures', () => {
  const env = {
    EVENBET_API_URL: 'https://api.x.test/',
    EVENBET_CLIENT_ID: 'c',
    EVENBET_SECRET_KEY: 's',
    EVENBET_SEAMLESS_KEY: 'k',
  };

  it('is off until all four keys are set', () => {
    expect(evenbetConfig({})).toBeNull();
    expect(evenbetConfig({ ...env, EVENBET_SEAMLESS_KEY: '' })).toBeNull();
    const c = evenbetConfig({ ...env, EVENBET_ALLOWED_IPS: ' 1.2.3.4 ,5.6.7.8,' })!;
    expect(c.apiUrl).toBe('https://api.x.test');
    expect(c.currency).toBe('BRL');
    expect(c.allowedIps).toEqual(['1.2.3.4', '5.6.7.8']);
    // Their email gives the URL with /api/web already on it.
    expect(evenbetConfig({ ...env, EVENBET_API_URL: 'https://api.x.test/api/web/' })!.apiUrl).toBe(
      'https://api.x.test',
    );
  });

  it('callback signature = sha256(raw body + Seamless Key)', () => {
    const raw = '{"method":"GetBalance","userId":123456,"currency":"USD"}';
    expect(callbackSignature(raw, 'k')).toBe(sha(raw + 'k'));
    expect(validCallbackSignature(Buffer.from(raw), sha(raw + 'k'), 'k')).toBe(true);
    expect(validCallbackSignature(Buffer.from(raw), sha(raw + 'k').toUpperCase(), 'k')).toBe(true);
    expect(validCallbackSignature(Buffer.from(raw + ' '), sha(raw + 'k'), 'k')).toBe(false);
    expect(validCallbackSignature(Buffer.from(raw), undefined, 'k')).toBe(false);
    expect(validCallbackSignature(Buffer.from(raw), 'short', 'k')).toBe(false);
  });

  it('request signature = sha256(values sorted by key + Secret Key), clientId and service keys left out', () => {
    const params = { userId: 'u1', nick: 'Ana', currency: 'BRL', lang: 'pt', authType: 'external', clientId: 'c', sign: 'x' };
    // sorted keys: authType, currency, lang, nick, userId
    expect(requestSignature(params, 's')).toBe(sha('externalBRLptAnau1' + 's'));
  });

  it('finds the lobby link wherever their answer puts it', () => {
    expect(redirectUrlIn({ 'redirect-url': 'https://a.test/x' })).toBe('https://a.test/x');
    expect(redirectUrlIn({ data: { attributes: { 'redirect-url': 'https://b.test' } } })).toBe('https://b.test');
    expect(redirectUrlIn({ data: { redirectUrl: 'https://c.test' } })).toBe('https://c.test');
    expect(redirectUrlIn({ data: { 'redirect-url': 'javascript:alert(1)' } })).toBeNull();
    expect(redirectUrlIn(null)).toBeNull();
  });

  it('turns a CAPA name into a nick their API accepts', () => {
    expect(evenbetNick('João da Silva')).toBe('Joao_da_Silva');
    expect(evenbetNick('  Zé   Ninguém!! ')).toBe('Ze_Ninguem');
    expect(evenbetNick('ÁÉÍÓÚ çã')).toBe('AEIOU_ca');
    expect(evenbetNick('🃏♠')).toBe('Jogador');
    expect(evenbetNick('a.b-c_d')).toBe('a.b-c_d');
    expect(evenbetNick('Maria Aparecida dos Santos')).toBe('Maria_Aparecida_dos');
    for (const n of ['João da Silva', 'x'.repeat(60), '😀']) expect(evenbetNick(n)).toMatch(/^[A-Za-z0-9_.-]{1,20}$/);
    expect(nickWithSuffix('Joao_da_Silva', '9e6d1296-2db8-436c')).toBe('Joao_da_Silva_9e6d12');
    expect(nickWithSuffix('x'.repeat(20), 'abcdef12')).toBe('x'.repeat(13) + '_abcdef');
  });

  it('says which money parameter is wrong', () => {
    const ok = { amount: 10000, currency: 'BRL', transactionId: '243101' };
    expect(moneyProblem(ok)).toBeNull();
    expect(moneyProblem({ ...ok, amount: 0 })).toBeNull();
    expect(moneyProblem({ ...ok, amount: undefined })).toBe('amount missing');
    expect(moneyProblem({ ...ok, amount: -5 })).toBe('amount -5 is not whole cents (0 or more)');
    expect(moneyProblem({ ...ok, amount: '10.5' })).toBe('amount "10.5" is not whole cents (0 or more)');
    expect(moneyProblem({ ...ok, transactionId: ' ' })).toBe('transactionId missing');
    expect(moneyProblem({ ...ok, currency: undefined })).toBe('currency missing');
  });

  it('a closed lobby lets only the testers in', () => {
    expect(lobbyOpenFor('u1', {})).toBe(false);
    expect(lobbyOpenFor('u1', env)).toBe(true);
    expect(lobbyOpenFor('u1', { ...env, EVENBET_LOBBY: 'open' })).toBe(true);
    const closed = { ...env, EVENBET_LOBBY: ' Closed ', EVENBET_TESTERS: 'u2, u3' };
    expect(lobbyOpenFor('u1', closed)).toBe(false);
    expect(lobbyOpenFor('u3', closed)).toBe(true);
  });

  it('reads the caller IP behind the proxy', () => {
    const req = (h: Record<string, string>, addr = '10.0.0.1') =>
      ({ headers: h, socket: { remoteAddress: addr } }) as never;
    expect(clientIp(req({ 'x-forwarded-for': '203.0.113.7, 10.1.1.1' }))).toBe('203.0.113.7');
    expect(clientIp(req({}, '::ffff:198.51.100.2'))).toBe('198.51.100.2');
    // Railway's edge sets X-Real-IP; a forged X-Forwarded-For must not win over it.
    expect(
      clientIp(req({ 'x-real-ip': '198.51.100.9', 'x-forwarded-for': '65.108.14.86' })),
    ).toBe('198.51.100.9');
  });
});
