-- A promotion can be closed to everyone but a given plan (client, 2026-11-26:
-- the welcome tournament is for annual subscribers only). Null = open to all.
ALTER TABLE "PromoEvent" ADD COLUMN "requiredPlan" "Subscription";
