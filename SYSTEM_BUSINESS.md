# Mizan Business — Business Tax Compliance System (Sri Lanka first)

> Working name. A sibling product to Mizan (personal tax & zakat). Same tech stack, same design system, same security baseline.

Mizan Business helps a company or sole proprietor **record sales, purchases, expenses and payments** and turns them into:
- **VAT**
- **SSCL**
- **withholding tax (WHT/AIT)**
- **corporate income tax**

for each period. Every result comes with a breakdown, a due date and a filing checklist. The tax rules are **data with effective dates and official sources**, not hard-coded numbers, so each country, sector or law change is a new rule version.

This file is the **source of truth** for building the system. Claude in VS Code reads it before every phase.

> **Integration:** Mizan Business is built **inside the existing Mizan app** (personal v1) as a second workspace type. Read section 0 first; it overrides anything else in this file where they differ.

---

## 0. Integration with Mizan (personal v1)

### 0.1 One app, two workspace types
- **Personal workspace** (existing v1): income tax, zakat, wealth. Data belongs to the **User** (`userId`). Routes stay as they are (`/dashboard`, `/entries`, `/tax`, `/zakat`, …).
- **Business workspace** (new): data belongs to an **Organisation** (`organisationId`), which users access through a **Membership** with a role. Routes are under **`/b/[orgSlug]/…`**.
- A user can have a personal workspace, one or more businesses, or both. The **sidebar switcher** moves between them.

### 0.2 Sign-up, onboarding and redirects
```
Sign up ──► /onboarding ──┬─ Personal ──► hasPersonal = true ──► /dashboard
                          └─ Business ──► create Organisation + OWNER Membership ──► /b/[slug]/dashboard
Sign in ──► /start ──► defaultWorkspace → /dashboard or /b/[slug]/dashboard (or /onboarding if unfinished)
```
- New `User` fields: `onboardingComplete Boolean @default(false)`, `hasPersonal Boolean @default(false)`, `defaultWorkspace String?` (`"PERSONAL"` or an organisation ID).
- **Migration for existing v1 users:** `onboardingComplete = true`, `hasPersonal = true`, `defaultWorkspace = "PERSONAL"`. Nobody who already uses v1 sees onboarding.
- **Guards:** all checks are server-side.
  - The personal layout requires `onboardingComplete && hasPersonal`.
  - The business layout requires `requireMembership(slug)`.
  - Anything else redirects or returns `notFound()`.

### 0.3 Schema rules when merging section 5 into the existing schema
- **Do not create a second `User` model.** Extend the existing one with the fields above and the `memberships` relation.
- **Name collisions with v1** get a business prefix. v1's `TaxPayment` stays as it is, and the business one becomes **`OrgTaxPayment`**. Do the same for any other collision found in Phase B0.
- Business enums must not reuse v1 enum names, e.g. `HawlRule` and `TxType` stay personal. Rename business enums if they clash.
- Every business model has `organisationId` with an index.

### 0.4 Code layout
- Business engines go in **`src/lib/engines/business/`** (`vat.ts`, `sscl.ts`, `wht.ts`, `cit.ts`, `capital-allowances.ts`, `deadlines.ts`, `thresholds.ts`) with tests in its `__tests__/`. v1's `src/lib/engines/tax.ts` and `zakat.ts` stay **unchanged**.
- Business server actions go in **`src/server/business/`**. Shared helpers (`requireUser`, `audit`) go in `src/server/`.
- Business pages go in **`src/app/(app)/b/[orgSlug]/…`**. The onboarding page is `src/app/(onboarding)/onboarding`, and `src/app/start/route.ts` handles the redirect.
- **The design is shared:** same tokens, components, shell and sidebar. The sidebar shows the personal nav or the business nav depending on the current workspace.

### 0.5 Regression rule
v1 is live and working. **After every business phase**:
- `npm test` must still pass **all v1 tests**
- the personal pages must still work: Dashboard, Entries, Tax, Zakat, Wealth, Reports
- a personal-only user must not be able to open any `/b/…` route

### 0.6 Build order
Use `docs/PROMPTS_BUSINESS.md` (phases B0–B16). It replaces the phase table in section 11.

---

## Table of contents
1. [Scope](#1-scope)
2. [Accuracy, trust and the rules registry](#2-accuracy-trust-and-the-rules-registry)
3. [Tech stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Data model](#5-data-model)
6. [Tax engines](#6-tax-engines)
7. [Workflows: periods, filing and locking](#7-workflows-periods-filing-and-locking)
8. [Screens and design](#8-screens-and-design)
9. [Security, privacy and ethics](#9-security-privacy-and-ethics)
10. [Testing](#10-testing)
11. [Build phases](#11-build-phases)
12. [Hosting and operations](#12-hosting-and-operations)
13. [Glossary](#13-glossary)
14. [Sources](#14-sources)

---

## 1. Scope

### 1.1 What the system does

| Area | Features |
|---|---|
| **Organisations** | Several businesses per account. Each has a profile: legal name, type (company / partnership / sole proprietor), TIN, VAT number, SSCL registration, business sector(s), residency, VAT filing frequency, year-of-assessment start. |
| **Team & roles** | Owner, Accountant, Bookkeeper, Viewer (read-only auditor). Invite by email. |
| **Customers & suppliers** | Name, TIN/VAT number, resident or non-resident, individual or company. |
| **Sales** | Invoices with lines. Each line has a VAT treatment (standard / zero-rated / exempt / out of scope) and an SSCL activity (import / manufacture / service / wholesale-retail / distributor / exempt). Amounts can be entered VAT-exclusive or VAT-inclusive. Credit notes. |
| **Purchases** | Invoices with input VAT. Each one is marked claimable / not claimable / apportion. Imports carry their customs declaration date. Debit notes. |
| **Expenses** | Category and a tax-deductibility flag (full / none / partial with %). |
| **Payments & WHT** | Payments to suppliers with **WHT deducted by us** (category → rate → net payment → certificate). Receipts from customers with **WHT deducted from us** (certificate received → tax credit). |
| **Fixed assets** | Cost, date in use, asset class, and **capital allowance** per year from rule data. Accounting depreciation is tracked separately. |
| **Tax centre** | VAT, SSCL, WHT and CIT tabs. Each period shows its computation, breakdown, due dates and status (Open → In review → Filed → Locked). |
| **Thresholds** | Warnings at 80% and 100% of the VAT and SSCL registration thresholds. |
| **Compliance calendar** | Every upcoming payment and return deadline. Email reminders 7 days and 1 day before. |
| **Reports** | VAT, SSCL and WHT schedules (CSV), the CIT computation, a WHT certificate register, a tax payments register, and an audit trail export. |
| **Audit trail** | Every create, edit, delete, lock and file action: who, when, before and after. It can't be edited. |

### 1.2 In scope for v1 (Sri Lanka)
- **VAT** at the standard rate, with zero-rated and exempt supplies, monthly or quarterly filers.
- **SSCL** on liable turnover by activity.
- **WHT / AIT**, in both directions (payer and recipient).
- **Corporate income tax:** computation, tax credits and quarterly instalments.
- The calendar, reports and audit trail.

### 1.3 Out of scope for v1 (documented, can be added later)
- **VAT on financial services.** It's a separate regime with a different base; the rate went from 18% to 20.5% on 1 Jul 2026.
- SVAT, the VAT regime for non-resident digital services, and BOI/SDP project concessions.
- Payroll (APIT, EPF and ETF), capital gains tax, transfer pricing, group consolidation and deferred tax.
- Direct e-filing to the IRD portal. The user files on the IRD portal themselves and records the reference number in Mizan Business.
- Full double-entry bookkeeping. v1 is document-based. A ledger can be added later (see 5.4).
- Other countries. The rule engine supports them, but v1 only seeds Sri Lanka.

### 1.4 Who it's for
Small and medium businesses and their accountants. **It supports professionals; it doesn't replace them.** Every return should be reviewed by a qualified accountant or tax adviser before filing.

---

## 2. Accuracy, trust and the rules registry

### 2.1 Principles
1. **Rules are data.** Every rate, threshold, liable-turnover share, due date and category lives in a `TaxRuleSet` with:
   - a tax type and a version
   - `effectiveFrom` and `effectiveTo` dates
   - a status: `ENACTED`, `PROPOSED` or `NEEDS_VERIFICATION`
   - a source URL and a note
   - its parameters as JSON, validated by Zod
2. **The engine picks the rule version by the transaction date** (the tax point for VAT, the period for SSCL, the payment date for WHT, the year of assessment for CIT). This handles rates that change mid-year automatically.
3. **Only `ENACTED` rules are used in calculations.**
   - `PROPOSED` rules can be previewed, but are never used for real returns.
   - `NEEDS_VERIFICATION` rules block the related calculation and show "Rule needs verification by an accountant."
4. **Use bills with care: the final Act can differ from the bill.**
   - Example: the 2026 VAT bill proposed cutting the VAT registration threshold to Rs 36M.
   - The final VAT (Amendment) Act No. 14 of 2026 **kept Rs 60M**.
   - Meanwhile, SSCL's threshold **was** cut to Rs 36M a year (Rs 9M a quarter) from 1 Jul 2026.
   - So rules are seeded only from enacted law or official IRD notices and circulars.
5. **Exact money maths:** `decimal.js` in code and `NUMERIC` in the database. Rounding is half-up to 2 decimals, applied **per document total**. The rounding rule is part of each rule set.
6. **Results are traceable.** Every number in a computation can be expanded to show the documents and rule version behind it.
7. **Professional review.**
   - A period can't move to **Filed** until a user with the Accountant role has marked it **Reviewed**.
   - An "Accountant review" banner shows on every return until then.

### 2.2 Reference data — Sri Lanka (checked 11 December 2026)

Seed these as `ENACTED` **only after you've confirmed each one against the source** in section 14. Anything marked ⚠ must be seeded as `NEEDS_VERIFICATION` until a qualified person confirms the exact legal definition.

| Tax | Rule | Value | Effective |
|---|---|---|---|
| CIT | Standard rate | 30% | current |
| CIT | Gaming, betting, liquor, tobacco | 45% | current |
| CIT | Concessionary rates (exports, BOI, special orders) | ⚠ only add per order/Act with its source | — |
| CIT | Quarterly instalment due dates | 15 Aug, 15 Nov, 15 Feb (in the YA) and 15 May (following YA) | YA 2026/27+ |
| CIT | Instalment basis | Based on the **preceding year's tax liability** (SET no longer required, Act No. 11 of 2026). Formula per Revised Circular SEC/2026/E/06 ⚠ implement from the circular's worked examples | YA 2026/27+ |
| CIT | Unpaid instalment penalty | up to 10% (informational warning) | current |
| CIT | Capital allowance rates by asset class | ⚠ from the Second Schedule of the Inland Revenue Act, entered with a source | — |
| VAT | Standard rate | 18% | since 1 Jan 2024 |
| VAT | Registration threshold | Rs 60M per 12 months or Rs 15M per taxable period | current (Act 14/2026 kept it) |
| VAT | Payment due | 20th of the month after the period | current |
| VAT | Return due | last day of the month after the period | current |
| VAT | Input credit time limit | local purchases: claim within 12 months of the invoice date. Imports: within 24 months of the customs declaration date | current |
| VAT | Financial services rate | 20.5% (out of scope v1) | from 1 Jul 2026 |
| SSCL | Rate | 2.5% of liable turnover | since 1 Oct 2022 |
| SSCL | Liable share of turnover | import 100% · manufacture 85% · services 100% · wholesale/retail 50% · registered distributor of local manufacturer 25% | current |
| SSCL | Registration threshold | Rs 9M per quarter (Rs 36M per year) | from 1 Jul 2026 |
| SSCL | Exemptions | First Schedule items ⚠ (e.g. wholesale/retail of motor vehicles exempt from 1 May 2026; petroleum retail exempt from 1 Jul 2025) | per item |
| SSCL | Return / payment dates | ⚠ confirm the current IRD schedule | — |
| WHT | Rates (Circular SEC/2026/E/04, 8 Jun 2026) | dividends 15% · interest 10% (AIT) · service fees to resident individuals 5% ⚠ (threshold and covered services per Act 11/2026) · most payments to non-residents (royalties, technical/management fees, rent, contract payments) 14% · non-resident transport/telecom 2% | from June 2026 |
| WHT | Remittance due | 15th of the month after the deduction | current |
| WHT | Certificates | must be issued to the recipient | current |
| PIT reference | Personal income tax | handled by Mizan (personal), not here | — |

**Rule of thumb:** when in doubt, seed as `NEEDS_VERIFICATION`. A blocked calculation is better than a wrong return.

---

## 3. Tech stack

The same as Mizan. Start from the Mizan starter zip (config, design tokens, money helpers) and replace the domain files.

| Layer | Choice |
|---|---|
| Runtime | Node.js 24 LTS |
| Framework | Next.js 16 (App Router) + TypeScript (strict) |
| UI | Tailwind CSS 4, shadcn/ui, Lucide, next-themes, Outfit font, **Warm Dark Glass** design (same tokens as Mizan) |
| Forms / validation | React Hook Form + Zod 4 (shared client/server schemas, plus Zod schemas for each rule set's params) |
| Database | PostgreSQL (Neon) + Prisma ORM 7 (`@prisma/adapter-pg`) |
| Auth | Clerk (users). **Organisations and roles in our own tables**, so we control access rules and audit them. |
| Money | decimal.js; `NUMERIC(16,2)` for amounts, `NUMERIC(7,4)` for rates |
| File storage | Private object storage (e.g. Vercel Blob private / Cloudflare R2 / S3). Downloads use short-lived signed URLs. **Have Claude verify the current best option.** |
| Email | Transactional email provider (e.g. Resend) for invites and reminders |
| Scheduled jobs | Hosting cron (e.g. Vercel Cron) for daily reminders and threshold checks |
| Charts | Recharts |
| Tests | Vitest (engines, server actions), Playwright (end-to-end, tenant isolation) |
| Quality | ESLint, Prettier, `npm audit`, Dependabot, CI on every push |

Versions: whatever the existing Mizan v1 repo uses. Don't upgrade major versions during the integration. Stay on Prisma 7.

---

## 4. Architecture

```
Browser (Next.js pages)
   │  Server Actions / Route Handlers
   ▼
Server layer (src/server)
   • requireMembership(orgId, minimumRole)  ← EVERY action starts here
   • Zod validation
   • period lock check (no edits inside Filed/Locked periods)
   • writes AuditLog in the same DB transaction as the change
   │
   ├─► Rules service (src/server/rules.ts): loads the ENACTED rule version for (taxType, date)
   │
   └─► Engines (src/lib/engines/*) — PURE functions, no DB, fully tested
         vat.ts · sscl.ts · wht.ts · cit.ts · capital-allowances.ts · deadlines.ts · thresholds.ts
   ▼
PostgreSQL (Neon) — every business table has organisationId
Object storage — attachments (private)
Cron → reminders, threshold checks
```

**The golden rules from Mizan still apply:**
- Engines never touch the database.
- Components never do tax maths.
- Every query is scoped by `organisationId` **and** checked against the user's membership and role.

### Folder structure

```
src/
├─ proxy.ts                      Clerk route protection
├─ app/
│  ├─ (auth)/sign-in, sign-up
│  ├─ (app)/
│  │  ├─ orgs/                   create/switch organisation
│  │  └─ [orgSlug]/
│  │     ├─ dashboard/
│  │     ├─ sales/ · purchases/ · expenses/ · payments/ · assets/
│  │     ├─ customers/ · suppliers/
│  │     ├─ tax/vat · tax/sscl · tax/wht · tax/cit
│  │     ├─ calendar/ · reports/ · audit/
│  │     └─ settings/ (profile, registrations, members, rules)
│  └─ api/cron/                  reminder + threshold jobs (protected by a secret)
├─ lib/
│  ├─ engines/  vat.ts sscl.ts wht.ts cit.ts capital-allowances.ts deadlines.ts thresholds.ts
│  │            __tests__/*.test.ts
│  ├─ rules/    schemas.ts (Zod schemas per tax type's params)
│  ├─ money.ts · validation.ts · db.ts · utils.ts
└─ server/
   ├─ auth.ts           requireUser(), requireMembership()
   ├─ audit.ts          writeAudit()
   ├─ rules.ts          getRule(taxType, date)
   ├─ periods.ts        open/review/file/lock
   └─ sales.ts purchases.ts expenses.ts payments.ts assets.ts tax-*.ts reports.ts
```

---

## 5. Data model

### 5.1 Prisma schema (core models)

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

enum Role { OWNER ACCOUNTANT BOOKKEEPER VIEWER }
enum EntityType { COMPANY PARTNERSHIP SOLE_PROPRIETOR }
enum TaxType { VAT SSCL WHT CIT }
enum RuleStatus { ENACTED PROPOSED NEEDS_VERIFICATION }
enum VatFrequency { MONTHLY QUARTERLY }
enum VatTreatment { STANDARD ZERO_RATED EXEMPT OUT_OF_SCOPE }
enum SsclActivity { IMPORT MANUFACTURE SERVICE WHOLESALE_RETAIL DISTRIBUTOR EXEMPT NOT_APPLICABLE }
enum InputVatStatus { CLAIMABLE NOT_CLAIMABLE APPORTION }
enum Deductibility { FULL NONE PARTIAL }
enum WhtDirection { DEDUCTED_BY_US DEDUCTED_FROM_US }
enum PeriodStatus { OPEN IN_REVIEW REVIEWED FILED LOCKED }
enum DocStatus { DRAFT POSTED VOID }

model User {
  id          String       @id @default(cuid())
  clerkId     String       @unique
  email       String
  name        String?
  memberships Membership[]
  createdAt   DateTime     @default(now())
}

model Organisation {
  id                 String        @id @default(cuid())
  slug               String        @unique
  legalName          String
  entityType         EntityType
  countryCode        String        @default("LK")
  currency           String        @default("LKR")
  tin                String?       // store encrypted (see 9.3)
  vatNumber          String?
  vatRegistered      Boolean       @default(false)
  vatFrequency       VatFrequency?
  ssclRegistered     Boolean       @default(false)
  citSectorCode      String?       // selects CIT rate rule, e.g. "STANDARD", "LIQUOR_TOBACCO_GAMING"
  resident           Boolean       @default(true)
  yearStartMonth     Int           @default(4)
  yearStartDay       Int           @default(1)
  memberships        Membership[]
  createdAt          DateTime      @default(now())
  updatedAt          DateTime      @updatedAt
}

model Membership {
  id             String       @id @default(cuid())
  organisationId String
  organisation   Organisation @relation(fields: [organisationId], references: [id], onDelete: Cascade)
  userId         String
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  role           Role
  createdAt      DateTime     @default(now())
  @@unique([organisationId, userId])
}

model Invitation {
  id             String   @id @default(cuid())
  organisationId String
  email          String
  role           Role
  tokenHash      String   @unique   // store a hash, never the raw token
  expiresAt      DateTime
  acceptedAt     DateTime?
}

/// Rules registry. organisationId null = global preset; set = an org-specific override (accountant only).
model TaxRuleSet {
  id             String     @id @default(cuid())
  organisationId String?
  countryCode    String
  taxType        TaxType
  code           String     // e.g. "LK_VAT_STANDARD", "LK_SSCL", "LK_WHT", "LK_CIT"
  version        Int
  status         RuleStatus
  effectiveFrom  DateTime   @db.Date
  effectiveTo    DateTime?  @db.Date
  params         Json       // validated by Zod schema for this taxType (src/lib/rules/schemas.ts)
  sourceUrl      String?
  sourceNote     String?
  verifiedBy     String?    // name/role of person who verified
  verifiedAt     DateTime?
  createdAt      DateTime   @default(now())
  @@unique([countryCode, code, version, organisationId])
  @@index([taxType, effectiveFrom])
}

model Party {               // customer or supplier
  id             String   @id @default(cuid())
  organisationId String
  name           String
  isCustomer     Boolean  @default(false)
  isSupplier     Boolean  @default(false)
  tin            String?
  vatNumber      String?
  resident       Boolean  @default(true)
  isIndividual   Boolean  @default(false)
  email          String?
  @@index([organisationId])
}

model SalesInvoice {
  id             String      @id @default(cuid())
  organisationId String
  partyId        String
  number         String
  issueDate      DateTime    @db.Date      // VAT tax point (v1 simplification — see 6.1)
  status         DocStatus   @default(DRAFT)
  isCreditNote   Boolean     @default(false)
  pricesIncludeVat Boolean   @default(false)
  lines          SalesLine[]
  netTotal       Decimal     @db.Decimal(16, 2)
  vatTotal       Decimal     @db.Decimal(16, 2)
  grossTotal     Decimal     @db.Decimal(16, 2)
  createdAt      DateTime    @default(now())
  updatedAt      DateTime    @updatedAt
  @@unique([organisationId, number])
  @@index([organisationId, issueDate])
}

model SalesLine {
  id            String       @id @default(cuid())
  invoiceId     String
  invoice       SalesInvoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  description   String
  quantity      Decimal      @db.Decimal(14, 3)
  unitPrice     Decimal      @db.Decimal(16, 2)
  net           Decimal      @db.Decimal(16, 2)
  vatTreatment  VatTreatment
  vatRate       Decimal      @db.Decimal(7, 4)   // snapshot of the rule used
  vat           Decimal      @db.Decimal(16, 2)
  ssclActivity  SsclActivity
  ruleSetIds    String[]                         // which rule versions produced the numbers
}

model PurchaseInvoice {
  id                String         @id @default(cuid())
  organisationId    String
  partyId           String
  supplierInvoiceNo String
  invoiceDate       DateTime       @db.Date
  isImport          Boolean        @default(false)
  customsDeclDate   DateTime?      @db.Date
  status            DocStatus      @default(DRAFT)
  isDebitNote       Boolean        @default(false)
  lines             PurchaseLine[]
  netTotal          Decimal        @db.Decimal(16, 2)
  vatTotal          Decimal        @db.Decimal(16, 2)
  grossTotal        Decimal        @db.Decimal(16, 2)
  claimedInPeriodId String?        // VAT period where input VAT was claimed
  @@index([organisationId, invoiceDate])
}

model PurchaseLine {
  id             String          @id @default(cuid())
  invoiceId      String
  invoice        PurchaseInvoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  description    String
  net            Decimal         @db.Decimal(16, 2)
  vat            Decimal         @db.Decimal(16, 2)
  inputVatStatus InputVatStatus
  isCapitalAsset Boolean         @default(false)
  deductibility  Deductibility   @default(FULL)
  deductiblePct  Decimal?        @db.Decimal(5, 2)
}

model Expense {
  id             String        @id @default(cuid())
  organisationId String
  date           DateTime      @db.Date
  category       String
  description    String?
  amount         Decimal       @db.Decimal(16, 2)
  deductibility  Deductibility @default(FULL)
  deductiblePct  Decimal?      @db.Decimal(5, 2)
  @@index([organisationId, date])
}

model FixedAsset {
  id               String   @id @default(cuid())
  organisationId   String
  name             String
  assetClass       String   // maps to capital-allowance rule params
  cost             Decimal  @db.Decimal(16, 2)
  dateInUse        DateTime @db.Date
  disposedOn       DateTime? @db.Date
  disposalProceeds Decimal? @db.Decimal(16, 2)
}

model WhtEntry {
  id               String       @id @default(cuid())
  organisationId   String
  direction        WhtDirection
  partyId          String
  paymentDate      DateTime     @db.Date
  category         String       // key in WHT rule params, e.g. "DIVIDEND", "INTEREST", "SERVICE_FEE_RESIDENT_INDIVIDUAL"
  gross            Decimal      @db.Decimal(16, 2)
  rate             Decimal      @db.Decimal(7, 4)
  wht              Decimal      @db.Decimal(16, 2)
  net              Decimal      @db.Decimal(16, 2)
  certificateNo    String?
  ruleSetId        String
  remittedInPaymentId String?
  @@index([organisationId, paymentDate])
}

model TaxPeriod {
  id             String       @id @default(cuid())
  organisationId String
  taxType        TaxType
  periodStart    DateTime     @db.Date
  periodEnd      DateTime     @db.Date
  label          String       // "2026-11", "2026 Q3", "YA 2026/27"
  status         PeriodStatus @default(OPEN)
  computation    Json?        // frozen snapshot when REVIEWED/FILED (inputs, rule versions, results)
  reviewedById   String?
  reviewedAt     DateTime?
  filedAt        DateTime?
  filingRef      String?      // IRD acknowledgement / reference
  @@unique([organisationId, taxType, periodStart])
}

model TaxPayment {
  id             String   @id @default(cuid())
  organisationId String
  taxType        TaxType
  periodId       String?
  paidOn         DateTime @db.Date
  amount         Decimal  @db.Decimal(16, 2)
  reference      String?
  note           String?   // e.g. "CIT instalment 2 YA 2026/27"
}

model CitAdjustment {       // manual tax adjustments for a YA (add-backs, exempt income, losses b/f)
  id             String   @id @default(cuid())
  organisationId String
  periodId       String
  kind           String   // "ADD_BACK" | "DEDUCTION" | "EXEMPT_INCOME" | "LOSS_BF" | "OTHER"
  description    String
  amount         Decimal  @db.Decimal(16, 2)
}

model Attachment {
  id             String   @id @default(cuid())
  organisationId String
  ownerType      String   // "SalesInvoice" | "PurchaseInvoice" | "WhtEntry" | ...
  ownerId        String
  storageKey     String   // private object key, never a public URL
  fileName       String
  mimeType       String
  sizeBytes      Int
  sha256         String
  uploadedById   String
  createdAt      DateTime @default(now())
}

/// Append-only. No update/delete actions exist for this table in code; DB user for the app has no DELETE grant on it in production.
model AuditLog {
  id             String   @id @default(cuid())
  organisationId String
  actorUserId    String
  action         String   // "create" | "update" | "delete" | "post" | "void" | "review" | "file" | "lock" | "export" | "role_change" ...
  entityType     String
  entityId       String
  before         Json?
  after          Json?
  ip             String?
  createdAt      DateTime @default(now())
  @@index([organisationId, createdAt])
}
```

Claude adds back-relations and indexes as needed. Every model with `organisationId` gets an index on it.

### 5.2 Document lifecycle
- **DRAFT:** freely editable and not included in tax computations.
- **POSTED:** included in computations. Can only be edited while its period is `OPEN`.
- **VOID:** excluded. You must give a reason, which is audit-logged.
- **Corrections after a period is Filed or Locked** are made with a credit note, debit note or adjustment dated in a **later open period**. Locked documents are never edited.

### 5.3 Rule params (Zod schemas, `src/lib/rules/schemas.ts`)

```ts
VatParams   = { standardRate, zeroRate: "0", thresholdAnnual, thresholdPerPeriod,
                paymentDueDay: 20, returnDue: "END_OF_NEXT_MONTH",
                inputCreditLimitMonthsLocal: 12, inputCreditLimitMonthsImport: 24,
                apportionmentMethod: "TURNOVER_RATIO" /* ⚠ verify */, vatBaseIncludesSscl: boolean /* ⚠ verify */ }
SsclParams  = { rate, liableShare: { IMPORT, MANUFACTURE, SERVICE, WHOLESALE_RETAIL, DISTRIBUTOR },
                thresholdPerQuarter, returnFrequency, paymentSchedule /* ⚠ verify */ }
WhtParams   = { categories: [{ key, label, rate, residency: "RESIDENT"|"NON_RESIDENT"|"ANY",
                payeeType: "INDIVIDUAL"|"COMPANY"|"ANY", monthlyThreshold?: string, finalTax?: boolean }],
                remittanceDueDay: 15 }
CitParams   = { rates: [{ sectorCode, rate }], instalmentDates: ["08-15","11-15","02-15","05-15"],
                instalmentBasis: "PRECEDING_YEAR_LIABILITY", returnDue: "11-30" /* ⚠ verify */,
                lossSetOffLimitPct?: string /* ⚠ verify */ }
CapitalAllowanceParams = { classes: [{ key, label, method: "STRAIGHT_LINE", years, firstYearPct? }] }  // ⚠ all values from the Second Schedule
```
All rates are strings representing decimals (e.g. `"0.18"`), so no floats ever enter the system.

### 5.4 Future: double-entry ledger
v1 computes tax from documents. v2 can add `Account` and `JournalEntry`/`JournalLine` with posting rules (e.g. a sales invoice debits Receivables and credits Revenue and VAT Output). Profit then comes from the ledger. The engines don't change, because they take figures as inputs.

---

## 6. Tax engines

These are all **pure functions** in `src/lib/engines/`. They take documents, figures and rule params, and return results with a full breakdown. They never read the database or the clock (dates are passed in). Every function has Vitest tests, including the worked examples below.

### 6.1 VAT (`vat.ts`)

**Line VAT**
- **Prices excluding VAT:** `vat = net × rate`
- **Prices including VAT:** `vat = gross × rate ÷ (1 + rate)`, and `net = gross − vat`
- **Zero-rated:** rate 0, but the supply still counts as a taxable supply (for the threshold and refund position)
- **Exempt / out of scope:** no VAT. Exempt supplies are tracked separately for apportionment.
- **Rate selection:** the rule version in force on the **tax point**. In v1 the tax point is the invoice issue date. ⚠ Confirm the tax point rules (e.g. advance payments) with an accountant.

**Period computation** `computeVatPeriod({ sales, purchases, period, rule })`:
```
outputVat      = Σ VAT on POSTED sales in period (credit notes negative)
inputClaimable = Σ VAT on POSTED purchases where
                   status = CLAIMABLE, or APPORTION × recovery ratio,
                   AND claim is within the time limit:
                     local:  period end ≤ invoiceDate + 12 months
                     import: period end ≤ customsDeclDate + 24 months
                   AND not already claimed in another period
recoveryRatio  = taxable supplies (standard + zero-rated) ÷ total supplies  (⚠ method per rule)
netVat         = outputVat − inputClaimable
result         = netVat > 0 ? PAYABLE : EXCESS (refund / carry forward per IRD rules ⚠)
paymentDue     = 20th of the month after period end
returnDue      = last day of the month after period end
```
Input VAT that's too old to claim is listed as **"expired — not claimable"**, never silently dropped.

**Worked examples (tests):**

| # | Case | Expected |
|---|---|---|
| V1 | Sales 10,000,000 standard; purchases 5,000,000 claimable | output 1,800,000 · input 900,000 · **payable 900,000** |
| V2 | VAT-inclusive sale of 118,000 | net 100,000.00 · VAT 18,000.00 |
| V3 | Exports 4,000,000 zero-rated; purchases 2,000,000 claimable | output 0 · input 360,000 · **excess 360,000** |
| V4 | Local purchase invoice dated 2025-10-15, claimed in the 2026-11 period | **expired**, 0 claimable, listed |
| V5 | Import, customs 2025-01-10, claimed 2026-11 (22 months) | claimable |
| V6 | Credit note −1,000,000 in the same period as V1 | output 1,620,000 · payable 720,000 |
| V7 | A sale dated the day before and the day after a rate change (synthetic rule set) | each uses its own rate |
| V8 | Monthly period 2026-11 | payment due 2026-12-20 · return due 2026-12-31 |

**Threshold monitor** (`thresholds.ts`): rolling 12-month and per-period taxable supplies compared with the thresholds. Returns `OK`, `WARN_80` or `EXCEEDED`, with the date it was crossed.

### 6.2 SSCL (`sscl.ts`)

```
relevantTurnover(activity) = Σ POSTED sales lines with that SSCL activity in the period (non-exempt)
liableTurnover             = Σ relevantTurnover(activity) × liableShare[activity]
levy                       = liableTurnover × rate (2.5%)
```
- Lines marked `EXEMPT` (First Schedule items) are excluded and listed separately.
- The **threshold check uses relevant (non-exempt) turnover before applying the share.** Example: a retailer with Rs 12M of quarterly turnover crosses the Rs 9M threshold even though its liable turnover is only Rs 6M.
- ⚠ **VAT and SSCL interaction:** whether VAT is charged on an SSCL-inclusive value must be confirmed from IRD guidance. It's controlled by `vatBaseIncludesSscl` in the VAT rule. Default to `NEEDS_VERIFICATION`.

**Worked examples (tests):**

| # | Case | Expected |
|---|---|---|
| S1 | Manufacturer, turnover 12,000,000 in the quarter | liable 10,200,000 · **levy 255,000** |
| S2 | Retailer, turnover 12,000,000 | liable 6,000,000 · **levy 150,000** · threshold exceeded (12M > 9M) |
| S3 | Service provider, turnover 8,000,000 | liable 8,000,000 · levy 200,000 · below the 9M threshold (`WARN_80`) |
| S4 | Mixed: services 4M + retail 6M + exempt 2M | liable 4M + 3M = 7M · levy 175,000 · exempt 2M listed |
| S5 | Distributor of a local manufacturer, turnover 10,000,000 | liable 2,500,000 · levy 62,500 |

### 6.3 Withholding tax (`wht.ts`)

**Deducted by us** (we pay a supplier, landlord, lender or shareholder):
```
category  → rule category (rate, residency, payee type, monthly threshold)
wht       = applies ? gross × rate : 0      (threshold checked against the payee's total for the month)
net       = gross − wht
liability : remit by the 15th of the next month; issue a certificate to the payee
```
**Deducted from us** (a customer, bank or company withheld tax from us): record the certificate. It becomes a **tax credit** in the CIT computation for the year of assessment.

**Worked examples (tests):**

| # | Case | Expected |
|---|---|---|
| W1 | Dividend 1,000,000 paid to a resident | WHT 150,000 · net 850,000 |
| W2 | Interest 500,000 | WHT 50,000 |
| W3 | Royalty 2,000,000 to a non-resident | WHT 280,000 |
| W4 | Service fee to a resident individual **below** the monthly threshold | WHT 0 (if the rule has a threshold) ⚠ |
| W5 | Same payee, two payments in a month crossing the threshold | WHT applies as the rule says ⚠ (implement from the circular) |
| W6 | Deductions on 3, 18 and 30 Sep | remittance due 15 Oct |
| W7 | Certificates received in the YA totalling 320,000 | CIT credit 320,000 |

### 6.4 Corporate income tax (`cit.ts`)

**Annual computation** `computeCit({ ya, figures, adjustments, capitalAllowances, credits, rule })`:
```
accountingProfit   = revenue − expenses (from POSTED documents, or entered from audited statements)
+ addBacks         = non-deductible expenses (deductibility NONE/PARTIAL), accounting depreciation, other add-backs
− deductions       = capital allowances (from capital-allowances.ts), other allowable deductions
− exemptIncome
= adjustedProfit
− lossesBroughtForward (subject to any limit ⚠)
= taxableIncome (≥ 0; a negative result becomes the loss carried forward)
grossTax           = taxableIncome × rate(sectorCode)     (several income streams at different rates → computed per stream)
− taxCredits       = WHT/AIT certificates received + instalments paid
= balancePayable (or refund)
```
- **Instalments** (`computeInstalments`): four instalments, due 15 Aug, 15 Nov, 15 Feb and 15 May. For YA 2026/27 onwards they're based on the **preceding year's liability**, using the formula in Revised Circular SEC/2026/E/06. ⚠ Implement it exactly from the circular, using its own worked examples as tests (including the case of no taxable income in the preceding year). Show a warning about the penalty for unpaid instalments.
- **Capital allowances** (`capital-allowances.ts`): per asset and per YA, from the rule params. Handle part years and disposals as the rules say. ⚠ No values are seeded until verified.

**Worked examples (tests):**

| # | Case | Expected |
|---|---|---|
| C1 | Taxable income 12,000,000, standard sector | gross tax 3,600,000 |
| C2 | C1 with credits 320,000 WHT + 2,000,000 instalments | balance 1,280,000 |
| C3 | Liquor/tobacco/gaming sector, taxable 10,000,000 | 4,500,000 |
| C4 | Adjusted profit −2,000,000 | taxable 0 · loss c/f 2,000,000 · tax 0 |
| C5 | Expense 500,000 marked NONE | added back in full |
| C6 | Instalment schedule for YA 2026/27 | dates 2026-08-15, 2026-11-15, 2027-02-15, 2027-05-15 |
| C7+ | Each worked example in Circular SEC/2026/E/06 | matches the circular |

### 6.5 Deadlines (`deadlines.ts`)
Builds the list of obligations from the organisation's registrations, VAT frequency, YA and the rule params:
- VAT payment and return
- SSCL return and payment
- WHT remittance
- CIT instalments and final return

Each obligation has a status: upcoming, due soon (7 days or less), overdue, or done (a payment or filing is recorded).

---

## 7. Workflows: periods, filing and locking

```
OPEN ──(Bookkeeper/Accountant: "Prepare")──► IN_REVIEW
IN_REVIEW ──(Accountant: "Mark reviewed")──► REVIEWED   ← computation snapshot frozen (inputs + rule versions + results)
REVIEWED ──(Owner/Accountant: "Mark filed" + IRD reference)──► FILED
FILED ──(automatic or Owner)──► LOCKED                    ← no edits to any document dated in the period
Reopen: only OWNER, with a reason, audit-logged, and only if not LOCKED.
```
- The **snapshot** means a filed return can always be reproduced, even if rules or documents change later.
- If documents change after REVIEWED, the period goes back to IN_REVIEW, with a banner saying "Figures changed since review".
- Filing happens on the **IRD portal**, by the user. Mizan Business prepares the figures and schedules and records the acknowledgement reference.

---

## 8. Screens and design

The design is the same **Warm Dark Glass** system as Mizan: the same tokens in `globals.css`, Outfit, floating glass panels, lime for actions and the active state, gold for gauges. Copy section 8 of Mizan's SYSTEM.md, including responsive rules and the "avoid" list.

| Screen | Content |
|---|---|
| **Org switcher** (sidebar top) | Logo tile with org initials, org name, your role. Create organisation. |
| **Dashboard** | Obligations due in the next 30 days (cards with countdown). VAT position this period (gauge: input vs output). SSCL this quarter. WHT to remit. CIT estimate vs instalments paid. Threshold meters. Recent activity. |
| **Sales / Purchases** | Table with filters, status chips (Draft / Posted / Void), a sheet form with a line editor (VAT treatment and SSCL activity per line), attachments, credit and debit notes. |
| **Expenses** | Quick add with category and a deductibility toggle. |
| **Payments & WHT** | Pay supplier → WHT category picker → shows gross, WHT and net live → certificate data. Receipts with WHT deducted from us → certificate register. |
| **Fixed assets** | Asset register and a capital allowance schedule per YA. |
| **Tax centre** | Tabs for VAT / SSCL / WHT / CIT. A period list with status chips. A period page has the computation breakdown (expandable down to the documents), the rule version and source, review / file / lock actions, and CSV exports. |
| **Calendar** | Month view and list of deadlines. Mark as paid or filed. |
| **Reports** | VAT, SSCL and WHT schedules; CIT computation (printable); WHT certificate register; tax payments; audit export. |
| **Settings** | Organisation profile, registrations, VAT frequency, CIT sector; Members and roles; **Rules registry** (view all versions; accountants can verify rules or add org overrides with a source). |
| **Audit log** | Filterable timeline: who, what, when, with before and after values. |

Show a persistent notice on tax screens: *"Prepared figures for review. Confirm with a qualified accountant before filing."*

---

## 9. Security, privacy and ethics

The full **Security, privacy & ethics baseline** from the New Project Playbook applies. These are the system-specific requirements on top of it.

### 9.1 Multi-tenant isolation (the most important control)
- Every business table has `organisationId`. **Every** query filters by it.
- Every server action starts with `requireMembership(orgId, minimumRole)`. It resolves the org from the URL slug, checks the signed-in user's membership and role, and **denies by default**.
- Never accept `organisationId` or a record ID from the client without checking it belongs to the user's org (this prevents IDOR).
- Tests: a Playwright suite where user B (another org) tries every route and action against org A's IDs. All must fail with not found or forbidden.

### 9.2 Roles

| Action | Owner | Accountant | Bookkeeper | Viewer |
|---|:-:|:-:|:-:|:-:|
| View everything in the org | ✓ | ✓ | ✓ | ✓ |
| Create/edit documents in OPEN periods | ✓ | ✓ | ✓ | — |
| Post / void documents | ✓ | ✓ | ✓ | — |
| Mark period reviewed | — | ✓ | — | — |
| Mark filed / lock | ✓ | ✓ | — | — |
| Reopen period | ✓ | — | — | — |
| Verify rules / add org rule overrides | — | ✓ | — | — |
| Manage members and roles | ✓ | — | — | — |
| Export data | ✓ | ✓ | — | ✓ (read-only exports) |
| Delete organisation | ✓ (with confirmation + 7-day grace) | — | — | — |

### 9.3 Data protection
- **Sensitive fields** (TIN, VAT number, NIC of individual payees, bank details if added later) are encrypted at rest with application-level encryption (AES-256-GCM, key in an environment variable, rotation documented). They're masked in the UI (e.g. `••••4521`) and only revealed to Owner or Accountant.
- **Attachments:**
  - stored in private storage only, and downloaded through short-lived signed URLs after a membership check
  - allowed types: PDF, PNG, JPG and CSV; maximum 10 MB
  - the type is checked from the file's content, not its name
  - a SHA-256 hash is stored, and filenames are cleaned
- **Never log** document contents, TINs, tokens or full personal data. Log IDs only.
- **Invitations:**
  - tokens are random, single-use and expire after 7 days
  - only a hash of the token is stored
  - the invite is bound to the invited email
- **Sessions and MFA:** Clerk. Require MFA for Owner and Accountant roles in production. On Clerk, MFA needs a paid plan, so budget for it before launch.
- **Rate limits** on sign-in, invites, exports and uploads.
- **Security headers and CSP** as in the playbook. CSRF protection on server actions.
- **Cron endpoints** are protected by a secret header, and are idempotent.

### 9.4 Integrity and audit
- The audit log is written **in the same database transaction** as the change. No code path edits or deletes audit rows. In production, the app's database role has no `DELETE` permission on `AuditLog`.
- Locked periods are enforced on the server, not just hidden in the UI.
- Filed computations are frozen snapshots, with the rule version IDs recorded.

### 9.5 Privacy law (PDPA Sri Lanka, effective 1 January 2027)
- The business (our customer) is the **controller** of its customers' and suppliers' personal data. We are a **processor**. Provide:
  - a Data Processing Agreement (DPA) template
  - a privacy policy and terms of service
  - a sub-processor list (hosting, database, auth, email, storage)
- **User rights:** export all organisation data (ZIP of CSVs plus attachments) and delete the organisation. Deletion goes through a 7-day grace period, then a hard delete, except records the law requires us to keep (see below).
- **Retention:** tax records must be kept for the period required by law. ⚠ Confirm the retention period under the Inland Revenue Act and VAT Act, and configure it. Deleting an org must respect it (archive, then delete when it expires).
- **Breach response plan** in the repo:
  1. contain the breach
  2. rotate keys
  3. assess what was affected
  4. notify affected organisations and the Data Protection Authority as the PDPA requires
  5. write a post-mortem

### 9.6 Ethics and honesty
- Make the "prepared for review" status and rule sources prominent. Never present figures as an official assessment.
- No dark patterns in plans or cancellation. Export is always free.
- Accessibility: WCAG 2.2 AA.

---

## 10. Testing

| Layer | What |
|---|---|
| Engines (Vitest) | Every worked example in 6.1–6.4, plus edge cases: zero, negatives (credit notes), rounding, rate change at period boundaries, time-limit boundaries, thresholds exactly at the limit |
| Rules | Zod schemas reject invalid params. The rule picker returns the right version for dates at, before and after `effectiveFrom`/`effectiveTo`. NEEDS_VERIFICATION blocks computation. |
| Server actions | Every action rejects a missing or insufficient role, and a foreign org's IDs. Locked periods reject edits. Audit rows are written. |
| End-to-end (Playwright) | Create org → invite accountant → add sales/purchases → prepare VAT → review → file → lock → edit attempt fails. Plus the tenant isolation suite. |
| Security | Injection and XSS inputs, upload of a disguised file (e.g. `.pdf` containing HTML), oversized file, expired invite token, cron without the secret, `npm audit` with no high or critical issues. |
| Manual | Compare one month of real (anonymised) data against figures prepared by an accountant. They must match before go-live. |

---

## 11. Build phases

**Integration build:** use `docs/PROMPTS_BUSINESS.md` (phases B0–B16) instead of this table. The table below is kept for reference if the business product is ever built as a standalone app.

| Phase | Builds |
|---|---|
| 0 | Starter check, upgrade packages, replace Mizan domain files with this spec's structure |
| 1 | Prisma schema (section 5) + migrations + seed rule sets (ENACTED only where verified; others NEEDS_VERIFICATION) |
| 2 | Rule schemas + rules service + **engines with all tests** (VAT, SSCL, WHT, CIT, deadlines, thresholds) |
| 3 | Auth (Clerk) + users + organisations + memberships + invitations + `requireMembership` + audit helper |
| 4 | App shell + design (Warm Dark Glass), org switcher, dashboard layout with placeholders |
| 5 | Customers/suppliers + Sales invoices (line editor, VAT incl/excl, credit notes, posting) |
| 6 | Purchases (input VAT status, imports, debit notes) + Expenses |
| 7 | VAT tab: periods, computation, breakdown, threshold monitor, CSV schedule |
| 8 | SSCL tab: liable turnover by activity, threshold, schedule |
| 9 | Payments & WHT (both directions), certificates, remittance tracking |
| 10 | Fixed assets + capital allowances + CIT computation + instalments |
| 11 | Period workflow (review/file/lock/reopen) + frozen snapshots |
| 12 | Compliance calendar + email reminders (cron) |
| 13 | Reports and exports + attachments (private storage) |
| 14 | Audit log UI + security hardening (rate limits, headers, encryption of sensitive fields, upload checks) |
| 15 | Privacy features (org export, delete with grace period, privacy policy/terms/DPA pages) |
| 16 | Full testing pass (section 10), accountant parallel-run, polish |

---

## 12. Hosting and operations
- **Vercel + Neon** (a production branch with backups and point-in-time restore), Clerk production with MFA, and private object storage. An email domain set up with SPF, DKIM and DMARC.
- Separate **development and production** keys everywhere. Production database credentials follow least privilege.
- **Monitoring:** error tracking, uptime checks, and alerts on cron failures.
- **Rule maintenance process:** after every Budget or new IRD circular:
  1. add new rule versions as `PROPOSED`
  2. switch them to `ENACTED` only once the Act or gazette is published and verified
  3. add tests for the new values
  4. tell users in the app ("VAT rule updated from 1 Jul 2026")
- **Monthly:** merge dependency updates after CI passes. **Quarterly:** run the security audit prompt and test a backup restore.

---

## 13. Glossary

| Term | Meaning |
|---|---|
| **CIT** | Corporate income tax, charged on taxable profit |
| **VAT** | Value added tax: output VAT on sales minus claimable input VAT on purchases |
| **Output / input VAT** | VAT you charge customers / VAT you paid suppliers |
| **Zero-rated vs exempt** | Zero-rated: taxable at 0%, so input VAT is claimable. Exempt: not taxable, so related input VAT is not claimable. |
| **SSCL** | Social Security Contribution Levy: 2.5% of liable turnover |
| **Liable turnover** | Turnover × the activity's liable share (e.g. retail 50%) |
| **WHT / AIT** | Withholding tax / advance income tax: tax deducted at source from payments |
| **YA** | Year of assessment (1 April – 31 March in Sri Lanka) |
| **Capital allowance** | Tax depreciation on business assets, at rates set by law |
| **Tax point** | The date that decides which period and rate a supply falls into |
| **Period lock** | No changes allowed to documents in a filed period |
| **Controller / processor** | PDPA roles: the business decides why data is processed (controller); the software provider processes it for them (processor) |

---

## 14. Sources

Re-check every source before seeding rules, and prefer the IRD's own notices and the gazetted Acts.

- Inland Revenue Department, Sri Lanka: https://www.ird.gov.lk (notices, circulars, VAT/SSCL/WHT guidance)
- Value Added Tax (Amendment) Act No. 14 of 2026: VAT threshold kept at Rs 60M; financial services 20.5% from 1 Jul 2026 (KPMG Tax Flash, July 2026)
- Social Security Contribution Levy (Amendment) Act No. 10 of 2026: SSCL threshold Rs 9M per quarter from 1 Jul 2026 (KPMG Tax Flash, April 2026; ACCA AB Magazine, July 2026)
- SSCL liable-turnover shares: SSCL Act No. 25 of 2022 and the IRD notice to taxpayers (Sept 2022); return format in Gazette 2310/20
- Inland Revenue (Amendment) Act No. 11 of 2026: WHT reforms, SET removed, instalments based on the preceding year (KPMG Tax Flash, June 2026; Daily Mirror explainer)
- IRD Circular SEC/2026/E/04 (8 June 2026): WHT/AIT rates and guidelines for withholding agents
- IRD Revised Circular SEC/2026/E/06 (6 Aug 2026): quarterly income tax instalment calculation
- VAT payment and return deadlines: IRD notices for monthly and quarterly periods in 2026 (e.g. payment by the 20th, return by the end of the following month)
- Corporate rates 30% / 45%: Chambers "Doing Business In 2026 — Sri Lanka"
- Personal Data Protection Act No. 9 of 2022 (amended by Act No. 22 of 2025): core provisions effective 1 Jan 2027 (Gazette 2498/16; Data Protection Authority, dpa.gov.lk)
- OWASP Top 10:2025: https://owasp.org/Top10/2025/

---

*Disclaimer: Mizan Business prepares tax figures for review. It is not tax or legal advice, and it is not an official assessment. Confirm every return with a qualified accountant or tax adviser and the Inland Revenue Department before filing.*
