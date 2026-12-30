import { INestApplication, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { resetDb } from '../test-utils/reset-db';
import { WalletService } from '../wallet/wallet.service';
import { callbackSignature, requestSignature } from './evenbet-config';
import { EVENBET_ACCOUNT_ID } from './evenbet-wallet.service';

const KEYS = {
  EVENBET_API_URL: 'https://api.evenbet.test',
  EVENBET_CLIENT_ID: 'capa-test',
  EVENBET_SECRET_KEY: 'secret-test',
  EVENBET_SEAMLESS_KEY: 'seamless-test',
  EVENBET_CURRENCY: 'BRL',
};

/**
 * Evenbeter Seamless Wallet (partner, 2026-12): their tables move the
 * player's money in our ledger through signed callbacks — never twice, never
 * below zero, always balanced.
 */
describe('Evenbeter wallet (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let jwt: JwtService;
  let wallet: WalletService;
  let counter = 0;
  const saved = { ...process.env };

  beforeAll(async () => {
    Object.assign(process.env, KEYS);
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
    prisma = new PrismaClient();
    jwt = app.get(JwtService);
    wallet = app.get(WalletService);
  });

  afterAll(async () => {
    process.env = saved;
    await prisma.$disconnect();
    await app.close();
  });

  beforeEach(async () => {
    Object.assign(process.env, KEYS);
    delete process.env.EVENBET_ALLOWED_IPS;
    await resetDb(prisma);
  });

  async function player(balanceCents = 0n): Promise<{ id: string; token: string }> {
    counter += 1;
    const user = await prisma.user.create({
      data: {
        phone: `+5511977700${counter.toString().padStart(3, '0')}`,
        displayName: `Jogador ${counter}`,
        cpf: `7700000000${counter.toString().padStart(2, '0')}`,
        birthDate: new Date('1990-01-01'),
      },
    });
    if (balanceCents > 0n) await wallet.deposit(user.id, balanceCents);
    return { id: user.id, token: await jwt.signAsync({ sub: user.id, phone: user.phone }) };
  }

  /** A callback exactly as their server sends it: JSON, signed over the raw bytes. */
  function call(
    body: Record<string, unknown>,
    opts: { sign?: string; ip?: string; forged?: string } = {},
  ) {
    const raw = JSON.stringify(body);
    const req = request(app.getHttpServer())
      .post('/evenbet/wallet')
      .set('Content-Type', 'application/json')
      .set('sign', opts.sign ?? callbackSignature(raw, KEYS.EVENBET_SEAMLESS_KEY));
    // Railway's edge sets X-Real-IP to the address it saw; X-Forwarded-For is what a caller may forge.
    if (opts.ip) req.set('X-Real-IP', opts.ip);
    if (opts.forged) req.set('X-Forwarded-For', opts.forged);
    return req.send(raw);
  }

  const balanceOf = async (userId: string) => Number(await wallet.getBalance(userId));
  const clearing = async () =>
    Number((await prisma.ledgerEntry.aggregate({ where: { accountId: EVENBET_ACCOUNT_ID }, _sum: { amountCents: true } }))._sum.amountCents ?? 0n);

  it('refuses a callback with a wrong signature', async () => {
    const p = await player(10000n);
    const res = await call({ method: 'GetBalance', userId: p.id }, { sign: 'deadbeef' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ errorCode: 1, errorDescription: 'Invalid signature' });
  });

  it('a body changed after signing is refused', async () => {
    const p = await player(10000n);
    const sign = callbackSignature(JSON.stringify({ method: 'GetBalance', userId: p.id }), KEYS.EVENBET_SEAMLESS_KEY);
    const res = await call({ method: 'GetCash', userId: p.id, amount: 100, currency: 'BRL', transactionId: 't0' }, { sign });
    expect(res.body.errorCode).toBe(1);
    expect(await balanceOf(p.id)).toBe(10000);
  });

  it('GetBalance answers the balance in cents', async () => {
    const p = await player(12300n);
    const res = await call({ method: 'GetBalance', userId: p.id, currency: 'BRL' });
    expect(res.body).toEqual({ balance: 12300, errorCode: 0, errorDescription: '' });
  });

  it('knows a player only by the dashed id the session sent (Evenbeter, 2026-12-30)', async () => {
    // Their side turns the same id with and without dashes into two players on
    // one balance, so only the dashed form we open sessions with is accepted.
    const p = await player(4500n);
    const bare = p.id.replace(/-/g, '');
    expect((await call({ method: 'GetBalance', userId: bare, currency: 'BRL' })).body).toEqual({ errorCode: 2, errorDescription: 'Player not found' });
  });

  it('GetCash takes the buy-in once, however often it is sent', async () => {
    const p = await player(10000n);
    const cash = { method: 'GetCash', userId: p.id, amount: 3000, currency: 'BRL', transactionId: 'buyin-1' };
    const first = await call(cash);
    expect(first.body).toEqual({ balance: 7000, errorCode: 0, errorDescription: '' });
    const again = await call(cash);
    expect(again.body).toEqual({ balance: 7000, errorCode: 0, errorDescription: 'Transaction already processed' });
    expect(await clearing()).toBe(3000);
  });

  it('GetCash beyond the balance: Insufficient funds, with the balance, nothing taken', async () => {
    const p = await player(1000n);
    const res = await call({ method: 'GetCash', userId: p.id, amount: 1001, currency: 'BRL', transactionId: 'big' });
    expect(res.body).toEqual({ balance: 1000, errorCode: 3, errorDescription: 'Insufficient funds' });
    expect(await balanceOf(p.id)).toBe(1000);
  });

  it('ReturnCash pays once even when retried (they resend every 30 s)', async () => {
    const p = await player(10000n);
    await call({ method: 'GetCash', userId: p.id, amount: 3000, currency: 'BRL', transactionId: 'b1' });
    const back = { method: 'ReturnCash', userId: p.id, amount: 5000, currency: 'BRL', transactionId: 'r1', transactionType: 'prize' };
    for (let i = 0; i < 3; i++) await call(back);
    expect(await balanceOf(p.id)).toBe(12000);
    expect(await clearing()).toBe(-2000); // they paid out 2000 more than they took
    const memo = await prisma.ledgerTransaction.findUnique({ where: { referenceId: 'evenbet:r1' } });
    expect(memo?.memo).toContain('transactionType=prize');
  });

  it('Rollback gives a GetCash back, once', async () => {
    const p = await player(10000n);
    await call({ method: 'GetCash', userId: p.id, amount: 4000, currency: 'BRL', transactionId: 'b2' });
    const rb = { method: 'Rollback', userId: p.id, referenceTransactionId: 'b2', transactionId: 'rb2' };
    expect((await call(rb)).body).toEqual({ balance: 10000, errorCode: 0, errorDescription: '' });
    expect((await call(rb)).body.errorDescription).toBe('Transaction already processed');
    expect(await balanceOf(p.id)).toBe(10000);
    expect(await clearing()).toBe(0);
  });

  it('Rollback of an unknown or someone else’s transaction is refused', async () => {
    const a = await player(10000n);
    const b = await player(10000n);
    await call({ method: 'GetCash', userId: a.id, amount: 1000, currency: 'BRL', transactionId: 'a1' });
    expect((await call({ method: 'Rollback', userId: a.id, referenceTransactionId: 'nope', transactionId: 'x' })).body.errorCode).toBe(5);
    expect((await call({ method: 'Rollback', userId: b.id, referenceTransactionId: 'a1', transactionId: 'y' })).body.errorCode).toBe(6);
    expect(
      (await call({ method: 'Rollback', userId: a.id, referenceTransactionId: 'a1', transactionId: 'z', amount: 999 })).body.errorCode,
    ).toBe(6);
    expect(await balanceOf(a.id)).toBe(9000);
  });

  it('bad requests: unknown player, wrong currency, missing or bad amount', async () => {
    const p = await player(10000n);
    expect((await call({ method: 'GetBalance', userId: 'nobody' })).body).toEqual({ errorCode: 2, errorDescription: 'Player not found' });
    expect((await call({ method: 'GetCash', userId: p.id, amount: 100, currency: 'USD', transactionId: 'c1' })).body.errorCode).toBe(4);
    expect((await call({ method: 'GetCash', userId: p.id, currency: 'BRL', transactionId: 'c2' })).body.errorCode).toBe(4);
    expect((await call({ method: 'GetCash', userId: p.id, amount: -5, currency: 'BRL', transactionId: 'c3' })).body.errorCode).toBe(4);
    expect((await call({ method: 'GetCash', userId: p.id, amount: 1.5, currency: 'BRL', transactionId: 'c4' })).body.errorCode).toBe(4);
    expect((await call({ method: 'Explode', userId: p.id })).body.errorCode).toBe(4);
    expect(await balanceOf(p.id)).toBe(10000);
  });

  it('logs which parameter failed (their staging sent currency "BLR")', async () => {
    const p = await player(10000n);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const res = await call({ method: 'ReturnCash', userId: p.id, amount: 10000, currency: 'BLR', transactionId: '243101' });
      // Their side still gets exactly their standard answer...
      expect(res.body).toEqual({ errorCode: 4, errorDescription: 'Invalid request params' });
      // ...and our log says why.
      expect(warn).toHaveBeenCalledWith('ReturnCash 243101: Invalid request params (currency "BLR" is not BRL)');

      await call({ method: 'GetBalance', userId: 'nobody' });
      expect(warn).toHaveBeenCalledWith('GetBalance : Player not found (no player "nobody")');

      await call({ method: 'GetBalance', userId: p.id }, { sign: 'bad' });
      expect(warn.mock.calls.map((c) => String(c[0]))).toContainEqual(
        expect.stringContaining('Invalid signature (sign does not match the body'),
      );
    } finally {
      warn.mockRestore();
    }
    expect(await balanceOf(p.id)).toBe(10000);
  });

  it('an amount of zero is valid: standing up with no chips, a free entry', async () => {
    const p = await player(10000n);
    const bust = { method: 'ReturnCash', userId: p.id, amount: 0, currency: 'BRL', transactionId: 'z1' };
    expect((await call(bust)).body).toEqual({ balance: 10000, errorCode: 0, errorDescription: '' });
    expect((await call(bust)).body.errorDescription).toBe('Transaction already processed');
    const free = { method: 'GetCash', userId: p.id, amount: 0, currency: 'BRL', transactionId: 'z2' };
    expect((await call(free)).body.errorCode).toBe(0);
    const undo = await call({ method: 'Rollback', userId: p.id, amount: 0, currency: 'BRL', transactionId: 'z3', referenceTransactionId: 'z2' });
    expect(undo.body.errorCode).toBe(0);
    expect(await balanceOf(p.id)).toBe(10000);
  });

  it('a self-excluded player cannot buy in, but still gets money back', async () => {
    const p = await player(10000n);
    await call({ method: 'GetCash', userId: p.id, amount: 2000, currency: 'BRL', transactionId: 'se1' });
    await prisma.playerLimit.create({ data: { userId: p.id, selfExcludedUntil: new Date(Date.now() + 86_400_000) } });
    const res = await call({ method: 'GetCash', userId: p.id, amount: 1000, currency: 'BRL', transactionId: 'se2' });
    expect(res.body.errorCode).toBe(3);
    expect(res.body.balance).toBe(8000);
    await call({ method: 'ReturnCash', userId: p.id, amount: 2000, currency: 'BRL', transactionId: 'se3' });
    expect(await balanceOf(p.id)).toBe(10000);
  });

  it('only their servers may call, once their IPs are set', async () => {
    process.env.EVENBET_ALLOWED_IPS = '203.0.113.7, 203.0.113.8';
    const p = await player(500n);
    expect((await call({ method: 'GetBalance', userId: p.id }, { ip: '198.51.100.1' })).status).toBe(403);
    const forged = await call(
      { method: 'GetBalance', userId: p.id },
      { ip: '198.51.100.1', forged: '203.0.113.8' },
    );
    expect(forged.status).toBe(403);
    const ok = await call({ method: 'GetBalance', userId: p.id }, { ip: '203.0.113.8' });
    expect(ok.body.balance).toBe(500);
  });

  it('is off without the keys: no callbacks, no entry in the app', async () => {
    delete process.env.EVENBET_SEAMLESS_KEY;
    const p = await player();
    expect((await call({ method: 'GetBalance', userId: p.id })).status).toBe(404);
    const status = await request(app.getHttpServer()).get('/evenbet/status').set('Authorization', `Bearer ${p.token}`);
    expect(status.body).toEqual({ enabled: false });
  });

  it('a closed lobby still answers their callbacks but keeps players out (production before launch)', async () => {
    const p = await player(2500n);
    const tester = await player();
    process.env.EVENBET_LOBBY = 'closed';
    process.env.EVENBET_TESTERS = tester.id;
    try {
      expect((await call({ method: 'GetBalance', userId: p.id })).body).toEqual({ balance: 2500, errorCode: 0, errorDescription: '' });
      const status = (t: string) => request(app.getHttpServer()).get('/evenbet/status').set('Authorization', `Bearer ${t}`);
      expect((await status(p.token)).body).toEqual({ enabled: false });
      expect((await status(tester.token)).body).toEqual({ enabled: true });
      const session = await request(app.getHttpServer()).post('/evenbet/session').set('Authorization', `Bearer ${p.token}`).send({});
      expect(session.status).toBe(503);
    } finally {
      delete process.env.EVENBET_LOBBY;
      delete process.env.EVENBET_TESTERS;
    }
  });

  it('opens their lobby with a signed session request', async () => {
    const p = await player();
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { attributes: { 'redirect-url': 'https://lobby.evenbet.test/?auth=abc' } } }), {
        status: 200,
      }),
    );
    try {
      const res = await request(app.getHttpServer())
        .post('/evenbet/session')
        .set('Authorization', `Bearer ${p.token}`)
        .set('X-Lang', 'es')
        .send({});
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ url: 'https://lobby.evenbet.test/?auth=abc' });

      const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(`https://api.evenbet.test/api/web/v2/app/users/${p.id}/session?clientId=capa-test`);
      const sent = Object.fromEntries(new URLSearchParams(init.body as string));
      // displayName "Jogador N": the space is not allowed there.
      expect(sent).toMatchObject({ userId: p.id, nick: `Jogador_${counter}`, lang: 'es', currency: 'BRL', authType: 'external' });
      expect((init.headers as Record<string, string>).sign).toBe(requestSignature(sent, KEYS.EVENBET_SECRET_KEY));
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('a nick already taken on their side is retried once with a piece of our id', async () => {
    const p = await player();
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ errors: [{ detail: 'Display name already exists', status: 422 }] }), { status: 422 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { attributes: { 'redirect-url': 'https://lobby.evenbet.test/?auth=b' } } }), { status: 200 }),
      );
    try {
      const res = await request(app.getHttpServer()).post('/evenbet/session').set('Authorization', `Bearer ${p.token}`).send({});
      expect(res.body).toEqual({ url: 'https://lobby.evenbet.test/?auth=b' });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      const second = Object.fromEntries(new URLSearchParams((fetchSpy.mock.calls[1][1] as RequestInit).body as string));
      expect(second.nick).toBe(`Jogador_${counter}_${p.id.replace(/-/g, '').slice(0, 6)}`);
      expect(((fetchSpy.mock.calls[1][1] as RequestInit).headers as Record<string, string>).sign).toBe(
        requestSignature(second, KEYS.EVENBET_SECRET_KEY),
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('any other refusal is not retried', async () => {
    const p = await player();
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ errors: [{ detail: 'Not Valid Request Signature' }] }), { status: 400 }));
    try {
      const res = await request(app.getHttpServer()).post('/evenbet/session').set('Authorization', `Bearer ${p.token}`).send({});
      expect(res.status).toBe(502);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('a self-excluded player gets no lobby link', async () => {
    const p = await player();
    await prisma.playerLimit.create({ data: { userId: p.id, selfExcludedUntil: new Date(Date.now() + 86_400_000) } });
    const res = await request(app.getHttpServer()).post('/evenbet/session').set('Authorization', `Bearer ${p.token}`).send({});
    expect(res.status).toBe(403);
  });
});
