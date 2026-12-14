-- Operator step after db:migrate. No password or customer data belongs here.
-- This is a backend service role. Tenant authorization stays in the Express API.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE ROLE invoicehub_api LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA invoicehub TO invoicehub_api;
GRANT SELECT ON invoicehub.schema_migrations TO invoicehub_api;
GRANT EXECUTE ON FUNCTION invoicehub.reserve_invoice(text,timestamptz,integer,integer) TO invoicehub_api;
DO $$
DECLARE rel text;
BEGIN
  FOREACH rel IN ARRAY ARRAY['beats','companies','invoices','otpverifications','payments','planpayments',
    'principals','products','salesmen','salesorders','shops','stockinwards','stockledgers','users','vehicles','invoiceusages']
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON invoicehub.%I TO invoicehub_api', rel);
    EXECUTE format('CREATE POLICY invoicehub_backend ON invoicehub.%I FOR ALL TO invoicehub_api USING (true) WITH CHECK (true)', rel);
  END LOOP;
END $$;
GRANT DELETE ON invoicehub.otpverifications, invoicehub.beats, invoicehub.salesmen, invoicehub.vehicles,
  invoicehub.products, invoicehub.principals, invoicehub.shops TO invoicehub_api;
COMMIT;
