CREATE SCHEMA invoicehub;

REVOKE ALL ON SCHEMA invoicehub FROM PUBLIC;

CREATE TABLE invoicehub."beats" (
  "companyId" text NOT NULL,
  "name" text NOT NULL,
  "areaCode" text,
  "deliveryDay" text CHECK ("deliveryDay" IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'Daily')),
  "assignedSalesmanId" text,
  "assignedVehicleId" text,
  "status" text CHECK ("status" IN ('Active', 'Inactive')),
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."beats" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."beats" ("companyId");

CREATE TABLE invoicehub."companies" (
  "name" text NOT NULL,
  "legalName" text,
  "tradeName" text,
  "gstin" text,
  "pan" text,
  "fssai" text,
  "stateCode" text NOT NULL,
  "stateName" text NOT NULL,
  "address" text,
  "addressLine2" text,
  "city" text,
  "pincode" text,
  "country" text,
  "phone" text,
  "email" text,
  "website" text,
  "invoicePrefix" text,
  "nextInvoiceSeq" numeric,
  "bankName" text,
  "accountNumber" text,
  "ifscCode" text,
  "upiId" text,
  "invoiceHeaderNote" text,
  "invoiceFooterNote" text,
  "signatoryLabel" text,
  "paperSize" text,
  "copyLabel" text,
  "isActive" boolean,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."companies" ENABLE ROW LEVEL SECURITY;

CREATE TABLE invoicehub."invoices" (
  "companyId" text NOT NULL,
  "invoiceNumber" text NOT NULL,
  "invoiceDate" timestamptz,
  "dueDate" timestamptz,
  "shopId" text NOT NULL,
  "shopName" text NOT NULL,
  "shopGstin" text,
  "shopStateCode" text NOT NULL,
  "shopAddress" text,
  "supplyType" text NOT NULL CHECK ("supplyType" IN ('INTRA_STATE', 'INTER_STATE')),
  "salesmanId" text,
  "vehicleId" text,
  "beatId" text,
  "principalId" text,
  "salesOrderId" text,
  "transportMode" text,
  "ewayBillNo" text,
  "invoiceDiscountType" text CHECK ("invoiceDiscountType" IN ('NONE', 'AMOUNT', 'PERCENT')),
  "invoiceDiscountValue" numeric,
  "grossAmount" numeric,
  "items" jsonb,
  "hsnSummary" jsonb,
  "subtotal" numeric NOT NULL,
  "totalDiscount" numeric,
  "cgstTotal" numeric,
  "sgstTotal" numeric,
  "igstTotal" numeric,
  "totalTax" numeric NOT NULL,
  "roundOff" numeric,
  "grandTotal" numeric NOT NULL,
  "amountPaid" numeric,
  "balanceDue" numeric NOT NULL,
  "settledAt" timestamptz,
  "status" text CHECK ("status" IN ('PAID', 'PARTIAL', 'UNPAID', 'OVERDUE', 'CANCELLED', 'DRAFT')),
  "notes" text,
  "createdBy" text,
  "creatorName" text,
  "activities" jsonb,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."invoices" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."invoices" ("companyId");

CREATE UNIQUE INDEX ON invoicehub."invoices" ("companyId", "invoiceNumber");

CREATE INDEX ON invoicehub."invoices" ("companyId", "invoiceDate" DESC);

CREATE TABLE invoicehub."otpverifications" (
  "phone" text,
  "email" text,
  "channel" text CHECK ("channel" IN ('phone', 'email')),
  "purpose" text NOT NULL CHECK ("purpose" IN ('REGISTER', 'RESET_PASSWORD')),
  "otpHash" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "verifiedAt" timestamptz,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."otpverifications" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."otpverifications" ("expiresAt");

CREATE INDEX ON invoicehub."otpverifications" ("phone", "purpose", "createdAt" DESC);

CREATE INDEX ON invoicehub."otpverifications" ("email", "purpose", "createdAt" DESC);

CREATE TABLE invoicehub."payments" (
  "companyId" text NOT NULL,
  "receiptNumber" text NOT NULL,
  "paymentDate" timestamptz,
  "shopId" text NOT NULL,
  "invoiceId" text NOT NULL,
  "amount" numeric NOT NULL,
  "mode" text NOT NULL CHECK ("mode" IN ('Cash', 'UPI', 'Bank', 'Cheque')),
  "referenceNumber" text,
  "notes" text,
  "recordedBy" text,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."payments" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."payments" ("companyId");

CREATE INDEX ON invoicehub."payments" ("companyId", "paymentDate" DESC);

CREATE TABLE invoicehub."planpayments" (
  "_id" text PRIMARY KEY,
  "companyId" text NOT NULL,
  "plan" text NOT NULL CHECK ("plan" IN ('Starter', 'Growth', 'Scale')),
  "amountPaise" numeric NOT NULL,
  "checkoutUrl" text NOT NULL,
  "startsAt" timestamptz NOT NULL,
  "endsAt" timestamptz NOT NULL,
  "linkExpiresAt" timestamptz,
  "status" text CHECK ("status" IN ('pending', 'paid', 'expired', 'cancelled')),
  "paidAt" timestamptz,
  "receipt" text,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."planpayments" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."planpayments" ("companyId", "status", "startsAt" DESC, "endsAt");

CREATE TABLE invoicehub."principals" (
  "companyId" text NOT NULL,
  "name" text NOT NULL,
  "code" text,
  "gstin" text,
  "contactPerson" text,
  "phone" text,
  "email" text,
  "address" text,
  "nextInvoiceNo" numeric,
  "isActive" boolean,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."principals" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."principals" ("companyId");

CREATE TABLE invoicehub."products" (
  "companyId" text NOT NULL,
  "name" text NOT NULL,
  "sku" text NOT NULL,
  "hsnCode" text NOT NULL,
  "gstRate" numeric NOT NULL,
  "unitsPerCase" numeric NOT NULL,
  "rate" numeric NOT NULL,
  "mrp" numeric,
  "purchaseRate" numeric,
  "stockQty" numeric NOT NULL,
  "stockTracked" boolean,
  "minStockLevel" numeric,
  "unit" text,
  "principalId" text,
  "isActive" boolean,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."products" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."products" ("companyId");

CREATE UNIQUE INDEX ON invoicehub."products" ("companyId", "sku");

CREATE TABLE invoicehub."salesmen" (
  "companyId" text NOT NULL,
  "name" text NOT NULL,
  "phone" text,
  "employeeCode" text,
  "email" text,
  "assignedBeatId" text,
  "assignedVehicleId" text,
  "status" text CHECK ("status" IN ('Active', 'Inactive')),
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."salesmen" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."salesmen" ("companyId");

CREATE TABLE invoicehub."salesorders" (
  "companyId" text NOT NULL,
  "orderNumber" text NOT NULL,
  "orderDate" timestamptz,
  "shopId" text NOT NULL,
  "salesmanId" text,
  "beatId" text,
  "principalId" text,
  "items" jsonb,
  "subtotal" numeric,
  "taxAmount" numeric,
  "totalAmount" numeric,
  "status" text CHECK ("status" IN ('PENDING', 'CONVERTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
  "convertedInvoiceId" text,
  "notes" text,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."salesorders" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."salesorders" ("companyId");

CREATE UNIQUE INDEX ON invoicehub."salesorders" ("companyId", "orderNumber");

CREATE TABLE invoicehub."shops" (
  "companyId" text NOT NULL,
  "partyCode" text,
  "name" text NOT NULL,
  "ownerName" text,
  "gstin" text,
  "pan" text,
  "fssaiNo" text,
  "email" text,
  "stateCode" text NOT NULL,
  "stateName" text,
  "phone" text,
  "address" text,
  "addressLine2" text,
  "city" text,
  "pincode" text,
  "beatId" text,
  "salesmanId" text,
  "isTrusted" boolean,
  "paymentTerms" text,
  "creditLimit" numeric,
  "currentBalance" numeric,
  "notes" text,
  "addedByApp" boolean,
  "isActive" boolean,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."shops" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."shops" ("companyId");

CREATE TABLE invoicehub."stockinwards" (
  "companyId" text NOT NULL,
  "inwardNumber" text NOT NULL,
  "supplierInvoiceNumber" text,
  "principalId" text,
  "supplierName" text,
  "inwardDate" timestamptz,
  "items" jsonb,
  "totalItems" numeric,
  "totalCases" numeric,
  "totalLooseUnits" numeric,
  "totalFreePieces" numeric,
  "totalUnits" numeric,
  "subtotal" numeric,
  "totalTax" numeric,
  "totalAmount" numeric,
  "remarks" text,
  "createdBy" text,
  "enteredByName" text,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."stockinwards" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."stockinwards" ("companyId");

CREATE INDEX ON invoicehub."stockinwards" ("companyId", "inwardDate" DESC);

CREATE TABLE invoicehub."stockledgers" (
  "companyId" text NOT NULL,
  "productId" text NOT NULL,
  "type" text NOT NULL CHECK ("type" IN ('INWARD', 'OUTWARD', 'ADJUSTMENT', 'RETURN')),
  "quantity" numeric NOT NULL,
  "quantityChange" numeric NOT NULL,
  "cases" numeric,
  "looseUnits" numeric,
  "balanceAfter" numeric NOT NULL,
  "unitCost" numeric,
  "referenceType" text CHECK ("referenceType" IN ('INVOICE', 'PURCHASE', 'MANUAL', 'SEED')),
  "referenceId" text,
  "referenceNumber" text,
  "supplierName" text,
  "remarks" text,
  "date" timestamptz,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."stockledgers" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."stockledgers" ("companyId");

CREATE INDEX ON invoicehub."stockledgers" ("productId");

CREATE INDEX ON invoicehub."stockledgers" ("companyId", "date" DESC);

CREATE TABLE invoicehub."users" (
  "name" text NOT NULL,
  "phone" text,
  "email" text,
  "isPhoneVerified" boolean,
  "password" text NOT NULL,
  "role" text CHECK ("role" IN ('admin', 'manager', 'accountant', 'staff', 'salesman')),
  "companyId" text NOT NULL,
  "companies" text[],
  "avatarUrl" text,
  "isActive" boolean,
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."users" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."users" ("companyId");

CREATE UNIQUE INDEX ON invoicehub."users" ("phone") WHERE "phone" <> '';

CREATE UNIQUE INDEX ON invoicehub."users" ("email") WHERE "email" <> '';

CREATE TABLE invoicehub."vehicles" (
  "companyId" text NOT NULL,
  "code" text,
  "vehicleNumber" text NOT NULL,
  "vehicleType" text,
  "driverName" text,
  "driverPhone" text,
  "capacityCases" numeric,
  "status" text CHECK ("status" IN ('Active', 'Inactive')),
  "_id" text PRIMARY KEY,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "__v" numeric
);

ALTER TABLE invoicehub."vehicles" ENABLE ROW LEVEL SECURITY;

CREATE INDEX ON invoicehub."vehicles" ("companyId");

CREATE TABLE invoicehub."invoiceusages" (
  "_id" text PRIMARY KEY,
  "total" numeric,
  "days" jsonb,
  "__v" numeric
);

ALTER TABLE invoicehub."invoiceusages" ENABLE ROW LEVEL SECURITY;

ALTER TABLE invoicehub."beats" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."invoices" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."payments" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."planpayments" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."principals" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."products" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."salesmen" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."salesorders" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."shops" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."stockinwards" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."stockledgers" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."users" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE invoicehub."vehicles" ADD FOREIGN KEY ("companyId") REFERENCES invoicehub.companies("_id") DEFERRABLE INITIALLY DEFERRED;
