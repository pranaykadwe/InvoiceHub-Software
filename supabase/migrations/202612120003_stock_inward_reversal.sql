-- Preserve inward history and make reversals idempotent.
ALTER TABLE invoicehub.stockinwards ADD COLUMN "reversedAt" timestamptz;
ALTER TABLE invoicehub.stockinwards ADD COLUMN "reversedBy" text;
