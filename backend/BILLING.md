# Workspace subscriptions

Each company starts with read-only access to its operational records. Profile, company onboarding, viewing records and downloads stay available. After payment, every plan enables the same tools. Invoice issuance, including sales-order conversion, uses daily and calendar-month allowances in Asia/Kolkata. Deleting or cancelling an issued invoice does not return allowance. Changing plans preserves the current month's usage.

## Confirm a subscription payment

Foremark confirms the final INR quote, including applicable taxes, with the customer. The public pricing page lists indicative prices. Profile links to https://invoicehub.foremark.in/pricing.

1. Configure a Razorpay webhook for `POST /api/billing/webhook` on the public HTTPS API. Subscribe to `payment_link.paid`, `payment_link.expired` and `payment_link.cancelled`. Set the matching `RAZORPAY_WEBHOOK_SECRET` on the backend.
2. In the merchant dashboard create a standard INR Payment Link for the final quoted amount. Turn off partial payments. In its notes set `invoicehub_company_id` to the company's MongoDB ID and `invoicehub_plan` to Starter, Growth or Scale. Register the link before sharing it.
3. From the backend directory, run `node src/scripts/registerPlanQuote.js plink_ID YYYY-MM-DD YYYY-MM-DD` with the merchant's `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and the backend's `MONGO_URI` in the operator environment. The dates are the agreed service start and exclusive end, at midnight in India. Use test credentials, test links and a separate webhook secret in staging.
4. The company administrator can now open **Pay quote** in Profile. A signed capture for the registered amount activates the quoted service period. Returning from checkout refreshes Profile. A future term starts on its agreed date. For overlapping paid terms the most recently started term takes precedence. Record a renewal with a new payment link and new service dates.

Merchant credentials belong on the server or operator machine. A plan purchase is separate from collections recorded against shop invoices. The hosted link is a one-time payment for a quoted period and does not automatically renew. Review refunds or service-period adjustments with the billing operator.

## Verification

From `backend` run `node --test test/billing.test.js`. The suite starts a disposable MongoDB instance. Set `MONGOMS_SYSTEM_BINARY` to an installed MongoDB executable to run offline.
