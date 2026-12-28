-- Audited admin balance adjustments (corrections, partner test balances):
-- balanced against one ADJUSTMENTS account so their net total is visible.
-- Only a new enum value.
ALTER TYPE "AccountType" ADD VALUE 'ADJUSTMENTS';
