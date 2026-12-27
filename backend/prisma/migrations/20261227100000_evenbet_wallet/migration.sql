-- Evenbeter Seamless Wallet (partner, 2026-12): the player's money stays in
-- our ledger; their tables take it with GetCash and give it back with
-- ReturnCash, through a clearing account. Only new enum values.
ALTER TYPE "AccountType" ADD VALUE 'EVENBET';
ALTER TYPE "TxnKind" ADD VALUE 'EVENBET_DEBIT';
ALTER TYPE "TxnKind" ADD VALUE 'EVENBET_CREDIT';
ALTER TYPE "TxnKind" ADD VALUE 'EVENBET_ROLLBACK';
