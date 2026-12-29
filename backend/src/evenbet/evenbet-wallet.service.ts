import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma, TxnKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../wallet/ledger.service';
import { WalletService } from '../wallet/wallet.service';
import { ensureAccount } from '../wallet/account-util';
import { isBlocked } from '../auth/user-status';
import { PlayerLimitService } from '../responsible/player-limit.service';

/** The clearing account for money at the Evenbeter tables. */
export const EVENBET_ACCOUNT_ID = '00000000-0000-0000-0000-000000000007';

/** Their error codes (Seamless Wallet). */
export const EB = {
  OK: 0,
  INVALID_SIGNATURE: 1,
  PLAYER_NOT_FOUND: 2,
  INSUFFICIENT_FUNDS: 3,
  INVALID_PARAMS: 4,
  REFERENCE_NOT_FOUND: 5,
  REFERENCE_INCOMPATIBLE: 6,
} as const;

export interface WalletAnswer {
  balance?: number;
  errorCode: number;
  errorDescription: string;
}

/** A callback as they send it (JSON); unknown fields are kept for the memo. */
export type WalletRequest = Record<string, unknown>;

const ref = (transactionId: string) => `evenbet:${transactionId}`;
const rollbackRef = (referenceTransactionId: string) => `evenbet-rollback:${referenceTransactionId}`;

/**
 * Evenbeter Seamless Wallet: their server asks; our ledger answers.
 *
 *   GetBalance  — the player's balance.
 *   GetCash     — take money for a seat, a tournament entry or a re-buy
 *                 (PLAYER → EVENBET).
 *   ReturnCash  — give money back: stand-up, prize, cancelled-tournament
 *                 refund (EVENBET → PLAYER).
 *   Rollback    — undo an earlier GetCash (referenceTransactionId). Their docs only
 *                 roll back withdrawals; a ReturnCash reversal is still handled,
 *                 guarded so the player never goes below zero.
 *
 * Every money move is one balanced ledger posting whose referenceId is their
 * transactionId, so a retried callback (they resend ReturnCash every 30 s for
 * two days) can never apply twice: it gets "Transaction already processed".
 * Amounts are integer cents.
 */
@Injectable()
export class EvenbetWalletService {
  private readonly logger = new Logger('EvenbetWallet');

  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
    private readonly wallet: WalletService,
    private readonly limits: PlayerLimitService,
  ) {}

  async handle(req: WalletRequest, currency: string): Promise<WalletAnswer> {
    const method = str(req.method);
    const userId = playerId(str(req.userId));
    if (!method) return this.refuse(req, EB.INVALID_PARAMS, 'method missing');
    if (!userId) return this.refuse(req, EB.INVALID_PARAMS, 'userId missing');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return this.refuse(req, EB.PLAYER_NOT_FOUND, `no player ${shown(userId)}`);

    // A currency, when sent, must be the wallet's.
    if (req.currency != null && str(req.currency)?.toUpperCase() !== currency) {
      return this.refuse(req, EB.INVALID_PARAMS, `currency ${shown(req.currency)} is not ${currency}`);
    }

    switch (method) {
      case 'GetBalance':
        return this.ok(userId);
      case 'GetCash':
        return this.getCash(req, userId, isBlocked(user));
      case 'ReturnCash':
        return this.returnCash(req, userId);
      case 'Rollback':
        return this.rollback(req, userId);
      default:
        return this.refuse(req, EB.INVALID_PARAMS, `unknown method ${shown(method)}`);
    }
  }

  /**
   * A refusal in their format (code + their standard description), with the
   * precise reason in our log — their side only sees the code, so this is
   * where "which parameter failed?" gets answered.
   */
  private refuse(req: WalletRequest, errorCode: number, why: string): WalletAnswer {
    const description = DESCRIPTIONS[errorCode] ?? 'Invalid request params';
    this.logger.warn(`${str(req.method) ?? '?'} ${str(req.transactionId) ?? ''}: ${description} (${why})`);
    return fail(errorCode, description);
  }

  private async getCash(req: WalletRequest, userId: string, blocked: boolean): Promise<WalletAnswer> {
    const problem = moneyProblem(req);
    if (problem) return this.refuse(req, EB.INVALID_PARAMS, problem);
    const p = moneyParams(req)!;
    if (await this.processed(ref(p.transactionId))) return this.ok(userId, 'Transaction already processed');

    // Same gates as our own tables: no real-money play while blocked or
    // self-excluded. Refused like a lack of funds, so their table says no.
    if (blocked) return { ...(await this.ok(userId)), errorCode: EB.INSUFFICIENT_FUNDS, errorDescription: 'Player blocked' };
    if (await this.limits.isSelfExcluded(userId)) {
      return { ...(await this.ok(userId)), errorCode: EB.INSUFFICIENT_FUNDS, errorDescription: 'Player self-excluded' };
    }

    const player = await this.wallet.ensurePlayerAccount(userId);
    const clearing = await this.clearingAccountId();
    const insufficient = 'Insufficient funds';
    try {
      await this.ledger.post({
        kind: TxnKind.EVENBET_DEBIT,
        referenceId: ref(p.transactionId),
        memo: memo('GetCash', req),
        postings: [
          { accountId: player.id, amountCents: -p.amount },
          { accountId: clearing, amountCents: p.amount },
        ],
        requireNonNegative: [{ accountId: player.id, message: insufficient }],
      });
    } catch (e) {
      if (isDuplicate(e)) return this.ok(userId, 'Transaction already processed');
      if (e instanceof BadRequestException && e.message === insufficient) {
        return { ...(await this.ok(userId)), errorCode: EB.INSUFFICIENT_FUNDS, errorDescription: insufficient };
      }
      throw e;
    }
    return this.ok(userId);
  }

  private async returnCash(req: WalletRequest, userId: string): Promise<WalletAnswer> {
    const problem = moneyProblem(req);
    if (problem) return this.refuse(req, EB.INVALID_PARAMS, problem);
    const p = moneyParams(req)!;
    if (await this.processed(ref(p.transactionId))) return this.ok(userId, 'Transaction already processed');

    // Always paid, even to a blocked player: it is their money coming back.
    const player = await this.wallet.ensurePlayerAccount(userId);
    const clearing = await this.clearingAccountId();
    try {
      await this.ledger.post({
        kind: TxnKind.EVENBET_CREDIT,
        referenceId: ref(p.transactionId),
        memo: memo('ReturnCash', req),
        postings: [
          { accountId: clearing, amountCents: -p.amount },
          { accountId: player.id, amountCents: p.amount },
        ],
      });
    } catch (e) {
      if (isDuplicate(e)) return this.ok(userId, 'Transaction already processed');
      throw e;
    }
    return this.ok(userId);
  }

  private async rollback(req: WalletRequest, userId: string): Promise<WalletAnswer> {
    const reference = str(req.referenceTransactionId);
    if (!reference) return this.refuse(req, EB.INVALID_PARAMS, 'referenceTransactionId missing');
    if (await this.processed(rollbackRef(reference))) return this.ok(userId, 'Transaction already processed');

    const original = await this.prisma.ledgerTransaction.findUnique({
      where: { referenceId: ref(reference) },
      include: { entries: { include: { account: true } } },
    });
    if (!original) return this.refuse(req, EB.REFERENCE_NOT_FOUND, `no transaction ${shown(reference)}`);

    const playerLeg = original.entries.find((e) => e.account.type === 'PLAYER');
    if (!playerLeg || playerLeg.account.userId !== userId) {
      return this.refuse(req, EB.REFERENCE_INCOMPATIBLE, `transaction ${shown(reference)} belongs to another player`);
    }
    // An amount, when sent, must be the original one.
    if (req.amount != null) {
      const amount = cents(req.amount);
      if (amount == null || amount !== abs(playerLeg.amountCents)) {
        return this.refuse(
          req,
          EB.REFERENCE_INCOMPATIBLE,
          `amount ${shown(req.amount)}, transaction ${shown(reference)} was ${abs(playerLeg.amountCents)}`,
        );
      }
    }

    const insufficient = 'Insufficient funds';
    try {
      await this.ledger.post({
        kind: TxnKind.EVENBET_ROLLBACK,
        referenceId: rollbackRef(reference),
        memo: memo('Rollback', req),
        // The original legs, reversed.
        postings: original.entries.map((e) => ({ accountId: e.accountId, amountCents: -e.amountCents })),
        // Undoing a ReturnCash takes money back from the player: never below zero.
        requireNonNegative:
          playerLeg.amountCents > 0n ? [{ accountId: playerLeg.accountId, message: insufficient }] : [],
      });
    } catch (e) {
      if (isDuplicate(e)) return this.ok(userId, 'Transaction already processed');
      if (e instanceof BadRequestException && e.message === insufficient) {
        return { ...(await this.ok(userId)), errorCode: EB.INSUFFICIENT_FUNDS, errorDescription: insufficient };
      }
      throw e;
    }
    this.logger.log(`rollback of ${reference} for ${userId}`);
    return this.ok(userId);
  }

  private async ok(userId: string, description = ''): Promise<WalletAnswer> {
    const balance = await this.wallet.getBalance(userId);
    return { balance: Number(balance), errorCode: EB.OK, errorDescription: description };
  }

  private async processed(referenceId: string): Promise<boolean> {
    return (await this.prisma.ledgerTransaction.count({ where: { referenceId } })) > 0;
  }

  private async clearingAccountId(): Promise<string> {
    const account = await ensureAccount(
      this.prisma,
      { id: EVENBET_ACCOUNT_ID },
      { id: EVENBET_ACCOUNT_ID, type: 'EVENBET' },
    );
    return account.id;
  }
}

function fail(errorCode: number, errorDescription: string): WalletAnswer {
  return { errorCode, errorDescription };
}

function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return null;
}

/**
 * Our player id as the callback names it. Their server keeps the id we open
 * the session with minus the dashes (staging, 2026-12-29: GetBalance for
 * "9e6d12962db8436ca7f449a0ef6eaa4a"), so a bare 32-hex id gets its dashes
 * back; anything else is looked up as sent.
 */
export function playerId(sent: string | null): string | null {
  const m = sent?.match(/^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/i);
  return m ? m.slice(1).join('-').toLowerCase() : sent;
}

/**
 * A whole number of cents, zero included (number or numeric string), else null.
 * Their rule: "amount must be a positive integer or zero" — a player who stands up
 * with no chips gets a ReturnCash of 0, and it must still be acknowledged (and
 * recorded, so its retries are "already processed").
 */
function cents(v: unknown): bigint | null {
  const s = typeof v === 'number' ? (Number.isSafeInteger(v) ? String(v) : '') : typeof v === 'string' ? v.trim() : '';
  if (!/^\d+$/.test(s)) return null;
  return BigInt(s);
}

const abs = (n: bigint) => (n < 0n ? -n : n);

/** Why a GetCash/ReturnCash can't be read (amount, currency, transactionId), or null. */
export function moneyProblem(req: WalletRequest): string | null {
  if (req.amount == null) return 'amount missing';
  if (cents(req.amount) == null) return `amount ${shown(req.amount)} is not whole cents (0 or more)`;
  if (!str(req.transactionId)) return 'transactionId missing';
  if (!str(req.currency)) return 'currency missing';
  return null;
}

/** A received value, quoted and cut short, for the log. */
function shown(v: unknown): string {
  return (JSON.stringify(v) ?? String(v)).slice(0, 60);
}

/** Their standard description for each code. */
const DESCRIPTIONS: Record<number, string> = {
  [EB.PLAYER_NOT_FOUND]: 'Player not found',
  [EB.INVALID_PARAMS]: 'Invalid request params',
  [EB.REFERENCE_NOT_FOUND]: 'Reference transaction does not exist',
  [EB.REFERENCE_INCOMPATIBLE]: 'Reference transaction has incompatible data',
};

/** GetCash/ReturnCash need amount, currency and transactionId. */
function moneyParams(req: WalletRequest): { amount: bigint; transactionId: string } | null {
  const amount = cents(req.amount);
  const transactionId = str(req.transactionId);
  if (amount == null || !transactionId || !str(req.currency)) return null;
  return { amount, transactionId };
}

/** What happened, for the statement: method plus their descriptive fields. */
function memo(method: string, req: WalletRequest): string {
  const extra = ['transactionType', 'tournamentId', 'tableId', 'sessionId']
    .map((k) => (req[k] != null ? `${k}=${String(req[k])}` : null))
    .filter(Boolean)
    .join(' ');
  const tx = str(req.transactionId) ?? '';
  return `Evenbeter ${method} ${tx}${extra ? ` (${extra})` : ''}`.slice(0, 500);
}

function isDuplicate(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}
