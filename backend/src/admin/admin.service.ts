import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { User, Withdrawal, WithdrawalStatus, Subscription, TxnKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { isBlocked } from '../auth/user-status';
import { ensureAccount } from '../wallet/account-util';

/** Counter-account for admin adjustments: its balance is minus their net total. */
export const ADJUSTMENTS_ACCOUNT_ID = '00000000-0000-0000-0000-000000000008';

// Amounts are returned as strings (cents) — BigInt is not JSON-serialisable and
// we never want to lose precision on money.
export interface AdminPlayer {
  id: string;
  displayName: string;
  phone: string;
  status: string;
  role: string;
  subscription: string;
  createdAt: Date;
  balanceCents: string;
  blocked: boolean;
  blockedUntil: Date | null;
  blockReason: string | null;
  // Responsible gaming — the player's OWN limits, so support can see why a
  // deposit was refused. Null when they have not set that one.
  selfExcludedUntil: Date | null;
  limitDailyCents: string | null;
  limitWeeklyCents: string | null;
  limitMonthlyCents: string | null;
  // Who brought the player (referral code), if anyone: an agent's code, or
  // the code of the player who invited them.
  agentCode: string | null;
  referrerCode: string | null;
  referrerName: string | null;
}

export interface AdminWithdrawal {
  id: string;
  userId: string;
  amountCents: string;
  pixKey: string;
  status: WithdrawalStatus;
  requestedAt: Date;
  settledAt: Date | null;
  adminNote: string | null;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  async listPlayers(): Promise<AdminPlayer[]> {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      include: { limits: true, agent: true, referredBy: { select: { referralCode: true, displayName: true } } },
    });
    const now = Date.now();
    return Promise.all(
      users.map(async (u) => {
        const account = await this.prisma.account.findUnique({ where: { userId: u.id } });
        const balance = account ? await this.ledger.balanceOf(account.id) : 0n;
        const excluded =
          u.limits?.selfExcludedUntil && u.limits.selfExcludedUntil.getTime() > now
            ? u.limits.selfExcludedUntil
            : null;
        return {
          selfExcludedUntil: excluded,
          limitDailyCents: u.limits?.dailyCents?.toString() ?? null,
          limitWeeklyCents: u.limits?.weeklyCents?.toString() ?? null,
          limitMonthlyCents: u.limits?.monthlyCents?.toString() ?? null,
          id: u.id,
          displayName: u.displayName,
          phone: u.phone,
          status: u.status,
          role: u.role,
          subscription: u.subscription,
          createdAt: u.createdAt,
          balanceCents: balance.toString(),
          blocked: isBlocked(u),
          blockedUntil: u.blockedUntil,
          blockReason: u.blockReason,
          agentCode: u.agent?.code ?? null,
          referrerCode: u.referredBy?.referralCode ?? null,
          referrerName: u.referredBy?.displayName ?? null,
        };
      }),
    );
  }

  async listWithdrawals(status?: WithdrawalStatus): Promise<AdminWithdrawal[]> {
    const withdrawals = await this.prisma.withdrawal.findMany({
      where: status ? { status } : undefined,
      orderBy: { requestedAt: 'desc' },
    });
    return withdrawals.map((w) => AdminService.serializeWithdrawal(w));
  }

  /**
   * Reject a user application. Only PENDING users (registered, never activated)
   * can be rejected. Deleting the row frees their phone + CPF so a new
   * registration can use them again.
   */
  async rejectApplication(userId: string): Promise<{ phone: string; cpf: string }> {
    const user = await this.requireUser(userId);
    if (user.status !== 'PENDING') {
      throw new BadRequestException('Only pending applications can be rejected.');
    }
    // Free the unique slots: remove the user (and their empty account).
    await this.prisma.account.deleteMany({ where: { userId } });
    await this.prisma.user.delete({ where: { id: userId } });
    return { phone: user.phone, cpf: user.cpf };
  }

  /**
   * Block a user. Temporary block: pass `untilMs` (epoch ms) in the future.
   * Permanent: omit `untilMs`. Cannot block an admin.
   */
  async blockUser(userId: string, reason: string, untilMs?: number): Promise<User> {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN') throw new BadRequestException('Cannot block an admin.');
    const blockedUntil = untilMs != null ? new Date(untilMs) : null;
    if (blockedUntil && blockedUntil.getTime() <= Date.now()) {
      throw new BadRequestException('Block expiry must be in the future.');
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: { status: 'BLOCKED', blockReason: reason, blockedUntil },
    });
  }

  /**
   * Set a player's subscription tier (Phase 1: manually granted by an admin;
   * the paid purchase flow waits on the client's pricing). `untilMs` optionally
   * sets an expiry; NONE clears any expiry.
   */
  async setSubscription(userId: string, subscription: Subscription, untilMs?: number): Promise<User> {
    await this.requireUser(userId);
    const subscriptionUntil =
      subscription === 'NONE' ? null : untilMs != null ? new Date(untilMs) : null;
    return this.prisma.user.update({
      where: { id: userId },
      data: { subscription, subscriptionUntil },
    });
  }

  /** Lift a block (temporary or permanent). */
  async unblockUser(userId: string): Promise<User> {
    await this.requireUser(userId);
    return this.prisma.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE', blockReason: null, blockedUntil: null },
    });
  }

  private async requireUser(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');
    return user;
  }

  // BigInt-safe view of a withdrawal (amount as a string).
  static serializeWithdrawal(w: Withdrawal): AdminWithdrawal {
    return {
      id: w.id,
      userId: w.userId,
      amountCents: w.amountCents.toString(),
      pixKey: w.pixKey,
      status: w.status,
      requestedAt: w.requestedAt,
      settledAt: w.settledAt,
      adminNote: w.adminNote,
    };
  }

  /**
   * Audited balance correction (or a partner's test balance): credits (+) or
   * debits (-) the player against the ADJUSTMENTS account, never below zero.
   * The controller writes the audit entry; the memo keeps the reason too.
   */
  async adjustBalance(userId: string, amountCents: number, reason: string): Promise<{ balanceCents: string }> {
    if (!Number.isSafeInteger(amountCents) || amountCents === 0) {
      throw new BadRequestException('O ajuste precisa de um valor diferente de zero.');
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Jogador não encontrado.');
    const player = await ensureAccount(this.prisma, { userId }, { type: 'PLAYER', userId });
    const adjustments = await ensureAccount(
      this.prisma,
      { id: ADJUSTMENTS_ACCOUNT_ID },
      { id: ADJUSTMENTS_ACCOUNT_ID, type: 'ADJUSTMENTS' },
    );
    const amount = BigInt(amountCents);
    await this.ledger.post({
      kind: TxnKind.ADJUSTMENT,
      memo: `Ajuste do administrador: ${reason.trim()}`.slice(0, 500),
      postings: [
        { accountId: adjustments.id, amountCents: -amount },
        { accountId: player.id, amountCents: amount },
      ],
      requireNonNegative:
        amount < 0n ? [{ accountId: player.id, message: 'O saldo do jogador não pode ficar negativo.' }] : [],
    });
    return { balanceCents: (await this.ledger.balanceOf(player.id)).toString() };
  }
}
