-- Run once as the database operator after all migrations, with a separate
-- password set securely after creation. No API or migration role membership.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE ROLE invoicehub_preview LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE invoicehub_preview SET default_transaction_read_only = on;
GRANT USAGE ON SCHEMA invoicehub TO invoicehub_preview;

-- Express authorizes company access. The private preview service can only
-- read business tables. Exclude OTPs, schema history and the billing function.
DO $$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['beats','companies','invoices','payments','planpayments',
    'principals','products','salesmen','salesorders','shops','stockinwards','stockledgers','users','vehicles','invoiceusages']
  LOOP
    EXECUTE format('GRANT SELECT ON invoicehub.%I TO invoicehub_preview', rel);
    EXECUTE format('CREATE POLICY invoicehub_preview_read ON invoicehub.%I FOR SELECT TO invoicehub_preview USING (true)', rel);
  END LOOP;
END $$;
COMMIT;
