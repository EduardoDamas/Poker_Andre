import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { resetDb } from '../test-utils/reset-db';
import { WalletService } from '../wallet/wallet.service';
import { ADJUSTMENTS_ACCOUNT_ID } from './admin.service';

/**
 * Admin balance adjustment: a credit or debit with a reason, balanced against
 * the ADJUSTMENTS account, audited, and never taking a player below zero.
 * (Used, among others, to give the partner's automated tests a funded player.)
 */
describe('Admin balance adjustment (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let prisma: PrismaClient;
  let wallet: WalletService;
  let counter = 0;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    jwt = app.get(JwtService);
    wallet = app.get(WalletService);
    prisma = new PrismaClient();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  async function makeUser(role: 'PLAYER' | 'ADMIN') {
    counter += 1;
    const user = await prisma.user.create({
      data: {
        phone: `+5511966600${counter.toString().padStart(3, '0')}`,
        displayName: `${role} ${counter}`,
        cpf: `6660000000${counter.toString().padStart(2, '0')}`,
        birthDate: new Date('1990-01-01'),
        role,
        status: 'ACTIVE',
      },
    });
    return { ...user, token: await jwt.signAsync({ sub: user.id, phone: user.phone }) };
  }

  const adjust = (token: string, id: string, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post(`/admin/users/${id}/adjust`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const balance = async (userId: string) => Number(await wallet.getBalance(userId));
  const adjustmentsTotal = async () =>
    Number(
      (await prisma.ledgerEntry.aggregate({ where: { accountId: ADJUSTMENTS_ACCOUNT_ID }, _sum: { amountCents: true } }))
        ._sum.amountCents ?? 0n,
    );

  it('credits and debits with a reason, balanced and audited', async () => {
    const admin = await makeUser('ADMIN');
    const p = await makeUser('PLAYER');

    const credit = await adjust(admin.token, p.id, { amountCents: 50000, reason: 'Saldo de teste Evenbeter' });
    expect(credit.status).toBe(201);
    expect(credit.body).toEqual({ ok: true, balanceCents: '50000' });

    const debit = await adjust(admin.token, p.id, { amountCents: -20000, reason: 'Correção' });
    expect(debit.body.balanceCents).toBe('30000');
    expect(await balance(p.id)).toBe(30000);
    // The counter-account mirrors the net total.
    expect(await adjustmentsTotal()).toBe(-30000);

    const audit = await prisma.auditLog.findMany({ where: { action: 'wallet.adjust' }, orderBy: { createdAt: 'asc' } });
    expect(audit).toHaveLength(2);
    expect(audit[0]).toMatchObject({ actorId: admin.id, targetId: p.id });
    expect(audit[0].metadata).toMatchObject({ amountCents: 50000, reason: 'Saldo de teste Evenbeter' });

    const tx = await prisma.ledgerTransaction.findFirst({ where: { kind: 'ADJUSTMENT' }, orderBy: { createdAt: 'asc' } });
    expect(tx?.memo).toContain('Saldo de teste Evenbeter');
  });

  it('never takes a player below zero', async () => {
    const admin = await makeUser('ADMIN');
    const p = await makeUser('PLAYER');
    await adjust(admin.token, p.id, { amountCents: 1000, reason: 'Teste' });
    const res = await adjust(admin.token, p.id, { amountCents: -1001, reason: 'Demais' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('O saldo do jogador não pode ficar negativo.');
    expect(await balance(p.id)).toBe(1000);
    expect(await prisma.auditLog.count({ where: { action: 'wallet.adjust' } })).toBe(1);
  });

  it('refuses zero, fractions, no reason, over the limit, unknown players', async () => {
    const admin = await makeUser('ADMIN');
    const p = await makeUser('PLAYER');
    expect((await adjust(admin.token, p.id, { amountCents: 0, reason: 'Nada' })).status).toBe(400);
    expect((await adjust(admin.token, p.id, { amountCents: 10.5, reason: 'Fração' })).status).toBe(400);
    expect((await adjust(admin.token, p.id, { amountCents: 100 })).status).toBe(400);
    expect((await adjust(admin.token, p.id, { amountCents: 100, reason: '' })).status).toBe(400);
    expect((await adjust(admin.token, p.id, { amountCents: 1_000_001, reason: 'Demais' })).status).toBe(400);
    expect((await adjust(admin.token, '00000000-0000-0000-0000-00000000dead', { amountCents: 100, reason: 'Ninguém' })).status).toBe(404);
    expect(await balance(p.id)).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'wallet.adjust' } })).toBe(0);
  });

  it('is for admins only', async () => {
    const player = await makeUser('PLAYER');
    const other = await makeUser('PLAYER');
    expect((await adjust(player.token, other.id, { amountCents: 100000, reason: 'Eu mesmo' })).status).toBe(403);
    expect((await adjust(player.token, player.id, { amountCents: 100000, reason: 'Eu mesmo' })).status).toBe(403);
    expect(await balance(player.id)).toBe(0);
  });
});
