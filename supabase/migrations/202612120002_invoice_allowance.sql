-- Returns a machine-readable result and serializes competing issuances on one
-- company-month row. The caller's transaction also creates the actual invoice.
CREATE FUNCTION invoicehub.reserve_invoice(
  company text, issued_at timestamptz, daily_limit integer, monthly_limit integer
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  period_id text := company || '/' || to_char(issued_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM');
  day_key text := to_char(issued_at AT TIME ZONE 'Asia/Kolkata', 'DD');
  used_month numeric;
  used_day numeric;
BEGIN
  INSERT INTO invoicehub.invoiceusages ("_id", total, days) VALUES (period_id, 0, '{}')
    ON CONFLICT ("_id") DO NOTHING;
  SELECT total, COALESCE((days ->> day_key)::numeric, 0) INTO STRICT used_month, used_day
    FROM invoicehub.invoiceusages WHERE "_id" = period_id FOR UPDATE;
  IF used_month >= monthly_limit THEN RETURN 'PLAN_MONTH_LIMIT'; END IF;
  IF used_day >= daily_limit THEN RETURN 'PLAN_DAY_LIMIT'; END IF;
  UPDATE invoicehub.invoiceusages SET total = total + 1,
    days = jsonb_set(COALESCE(days, '{}'::jsonb), ARRAY[day_key], to_jsonb(used_day + 1))
    WHERE "_id" = period_id;
  RETURN 'OK';
END;
$$;
REVOKE ALL ON FUNCTION invoicehub.reserve_invoice(text,timestamptz,integer,integer) FROM PUBLIC;
