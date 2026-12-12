# Mizan Business — integration prompts (phases B0–B16)

These prompts add the **business workspace** to the existing, working **Mizan v1** (personal).

How to use:
1. Paste the **Kickoff prompt** into Claude in VS Code once.
2. After each phase:
   - test what Claude lists **and** check that the personal side still works
   - commit (Source Control → check `.env.local` isn't listed → Commit → Sync)
   - type **`next phase`**

---

## Kickoff prompt (paste this first)

```
We are adding a BUSINESS workspace to my existing, working Mizan app (personal income tax & zakat, v1).
Before doing anything, read CLAUDE.md, SYSTEM.md (personal v1), SYSTEM_BUSINESS.md (especially
section 0 "Integration with Mizan", which overrides the rest of that file) and look at
docs/design-reference.png.

Rules for this whole project:
- v1 must keep working. Never change v1 behaviour, v1 engines (src/lib/engines/tax.ts, zakat.ts) or
  v1 tests unless a phase explicitly says so. After every phase run ALL tests and tell me which personal
  pages to re-check.
- Business tax maths lives only in src/lib/engines/business/ as pure functions with tests.
- Only ENACTED rules are used in calculations. Never invent tax rates; anything marked ⚠ in
  SYSTEM_BUSINESS.md is seeded as NEEDS_VERIFICATION.
- Security baseline from CLAUDE.md applies: every business query is scoped by organisationId AND
  checked with requireMembership(orgSlug, role); never trust ids from the client.

We build in the phases in docs/PROMPTS_BUSINESS.md, ONE phase at a time. Do Phase B0 now.
At the end of every phase:
- explain what you did in plain English
- tell me exactly what to test (business + personal regression)
- do a short security self-check
- suggest a commit message
- then wait until I type "next phase"
```

---

## Phase B0 — Review and integration plan (no code changes)

```
Phase B0. Do not change any code yet.
1. Run npm test, typecheck, lint and build, and report the baseline (all must pass before we start).
2. Read the existing prisma/schema.prisma and the src/ structure. List every naming collision with
   SYSTEM_BUSINESS.md section 5 (models, enums, routes, files) and the rename you propose
   (e.g. business TaxPayment → OrgTaxPayment).
3. Write docs/INTEGRATION_PLAN.md: final route map, schema changes, new folders, risks to v1, and how
   we keep v1 safe. Show me the plan and wait for my OK.
```

## Phase B1 — Onboarding, workspaces and switcher

```
Phase B1 (onboarding + workspaces), following SYSTEM_BUSINESS.md section 0.2–0.4:
1. Schema:
   - extend User with onboardingComplete, hasPersonal and defaultWorkspace
   - add Organisation, Membership, Invitation and AuditLog (business versions, with renames from the plan)
   - migrate (dev branch DB)
   - data migration: existing users get onboardingComplete=true, hasPersonal=true, defaultWorkspace="PERSONAL"
2. Clerk redirects (check current Clerk docs for exact env var names): after sign-up → /onboarding,
   after sign-in → /start. Update .env.local and .env.example (names only, never print values).
3. src/app/start/route.ts: server-side redirect by onboarding status and defaultWorkspace (verify membership).
4. /onboarding in our Warm Dark Glass design:
   - two large selectable cards: Personal (income tax & zakat) and Business (VAT, SSCL, WHT, corporate tax)
   - Business form: legal name, entity type, sector, VAT registered, VAT frequency, SSCL registered
   - Zod validation on the server
   - create the Organisation with a unique safe slug + an OWNER Membership + an audit row
5. Guards: the personal layout requires onboardingComplete && hasPersonal. A new /b/[orgSlug] layout
   calls requireMembership(orgSlug) (src/server/auth.ts) → notFound() if not a member.
6. Sidebar workspace switcher (Personal + each business, "+ Add personal", "+ Add business").
   Switching updates defaultWorkspace. The business dashboard is a placeholder for now.
7. Tests:
   - redirects
   - a personal-only user gets 404 on /b/*
   - user B can't open user A's business
   - slug uniqueness
   - existing v1 users go straight to /dashboard
```

## Phase B2 — Business schema and rules seed

```
Phase B2. Add the rest of SYSTEM_BUSINESS.md section 5 to prisma/schema.prisma, applying the renames
from docs/INTEGRATION_PLAN.md: TaxRuleSet, Party, SalesInvoice/SalesLine, PurchaseInvoice/PurchaseLine,
Expense (business), FixedAsset, WhtEntry, TaxPeriod, OrgTaxPayment, CitAdjustment and Attachment,
with indexes on organisationId. Migrate.
Seed Sri Lanka rule sets from section 2.2:
- ENACTED only for values listed without ⚠, with sourceUrl and sourceNote filled in
- every ⚠ item as NEEDS_VERIFICATION with empty or placeholder params that BLOCK calculation
Show me the seeded rules in Prisma Studio.
```

## Phase B3 — Rules service and engines (with all tests)

```
Phase B3.
- Create src/lib/rules/schemas.ts (Zod schemas for each tax type's params, rates as decimal strings).
- Create src/server/business/rules.ts: getRule(orgId, taxType, date), which returns the ENACTED version
  (an org override first, then the global one) or throws "Rule needs verification".
- Build the pure engines in src/lib/engines/business/: vat.ts, sscl.ts, wht.ts, cit.ts,
  capital-allowances.ts, deadlines.ts and thresholds.ts, exactly as in SYSTEM_BUSINESS.md section 6.
- Write Vitest tests for EVERY worked example (V1–V8, S1–S5, W1–W7, C1–C6) plus the edge cases in
  section 10.
- For the CIT instalment formula and anything marked ⚠, write the function and its test cases but mark
  the tests as .todo with a note that they need the official circular's examples. Don't guess the numbers.
- Run all tests (v1 + business) until green, and explain each engine to me simply.
```

## Phase B4 — Business shell, members and audit

```
Phase B4.
- Business layout under /b/[orgSlug]: the same shell and design as personal, with the business nav
  (Dashboard, Sales, Purchases, Expenses, Payments & WHT, Assets, Tax centre, Calendar, Reports,
  Audit, Settings).
- Org switcher at the top of the sidebar.
- Settings: organisation profile (TIN and VAT number encrypted at rest with AES-256-GCM, key in
  .env.local as a new variable; masked in the UI), registrations and VAT frequency.
- Members: invite by email (hashed single-use token, 7-day expiry, bound to the email), roles,
  remove member. Enforce the role matrix from section 9.2 on the server.
- Audit helper src/server/audit.ts: write the audit row in the same transaction as each change.
- Business dashboard layout with placeholder cards.
```

## Phase B5 — Customers, suppliers and sales

```
Phase B5. Parties (customers and suppliers) and Sales invoices as in SYSTEM_BUSINESS.md:
- line editor with VAT treatment and SSCL activity per line
- prices VAT-inclusive or VAT-exclusive
- totals calculated by the VAT engine with the rule for the issue date
- invoice numbering, credit notes, Draft/Posted/Void with a reason
- edits blocked in non-OPEN periods
- audit rows; mobile-friendly table and sheet form
```

## Phase B6 — Purchases and expenses

```
Phase B6.
- Purchase invoices: input VAT status per line (claimable / not / apportion), imports with customs
  declaration date, debit notes, capital asset flag.
- Business expenses with deductibility (full/none/partial %).
- Same lifecycle, period-lock and audit rules as sales.
```

## Phase B7 — VAT

```
Phase B7. Tax centre → VAT tab:
- period list for the org's VAT frequency
- period page: output VAT, claimable input VAT, expired input VAT (listed, not dropped), apportionment
  if used, net payable/excess, due dates
- each figure expands to the documents behind it, with the rule version and source
- threshold monitor on the dashboard (OK / 80% / exceeded)
- CSV schedule export
- all maths via engines/business/vat.ts
```

## Phase B8 — SSCL

```
Phase B8. Tax centre → SSCL tab:
- relevant turnover by activity, exempt turnover listed, liable turnover, levy, threshold status
  (using relevant turnover before the liable share)
- due dates from the rule (or a "needs verification" banner)
- CSV schedule
- all maths via engines/business/sscl.ts
```

## Phase B9 — Payments and WHT

```
Phase B9.
- Payments to suppliers with the WHT category picker. Gross / WHT / net shown live, with monthly
  thresholds per payee from the rule.
- Certificate data and PDF-printable certificate.
- Remittance tracking (due on the 15th of the next month).
- Receipts with WHT deducted from us: a certificate register that feeds CIT credits.
- All maths via engines/business/wht.ts.
```

## Phase B10 — Fixed assets and corporate income tax

```
Phase B10.
- Fixed asset register and capital allowance schedule. Blocked with a clear message while
  capital-allowance rules are NEEDS_VERIFICATION.
- CIT tab per YA: accounting profit from posted documents (or entered from audited statements),
  add-backs, deductions, exempt income, losses b/f (CitAdjustment), taxable income, rate by sector,
  credits (WHT received + instalments paid), balance.
- Instalment schedule and payments (OrgTaxPayment).
- All maths via engines/business/cit.ts.
```

## Phase B11 — Period workflow

```
Phase B11. Period workflow from SYSTEM_BUSINESS.md section 7:
- Open → In review → Reviewed (Accountant only; freezes a computation snapshot with rule version ids)
  → Filed (IRD reference) → Locked
- reopen (Owner only, with a reason)
- a "figures changed since review" banner
- server-side enforcement of locks; audit every transition
```

## Phase B12 — Compliance calendar and reminders

```
Phase B12.
- Calendar (month and list) built from engines/business/deadlines.ts.
- Mark paid or filed.
- Daily cron route protected by a secret header (new .env.local variable), idempotent. Sends email
  reminders 7 days and 1 day before each deadline to Owner and Accountant.
- Use a transactional email provider (verify the current best option and its env vars; add the names
  to .env.example).
```

## Phase B13 — Reports and attachments

```
Phase B13.
- Reports: VAT, SSCL and WHT schedules (CSV), CIT computation (printable), WHT certificate register,
  tax payments register, audit export.
- Attachments on documents:
  - private object storage (verify the best current option)
  - type checked from content, 10 MB max, SHA-256 stored
  - signed short-lived download URLs after a membership check
```

## Phase B14 — Audit UI and security hardening

```
Phase B14.
- Audit log page with filters.
- Then run the full security audit from my playbook against OWASP Top 10:2025 for the WHOLE app
  (personal + business):
  - tenant isolation
  - rate limits (sign-in, invites, exports, uploads)
  - security headers and CSP
  - encryption of sensitive fields
  - upload checks
  - no personal data in logs
  - npm audit
- Fix critical and high issues first, and write docs/SECURITY-REVIEW.md.
```

## Phase B15 — Privacy (PDPA)

```
Phase B15.
- Organisation data export (ZIP of CSVs + attachments).
- Organisation deletion with a 7-day grace period that respects the legal retention period
  (configurable; mark it as needing verification).
- Update the privacy policy and terms for business users (controller vs processor), add a DPA
  template page and a sub-processor list.
- Make sure personal-workspace export and delete still work.
```

## Phase B16 — Full testing, regression and release prep

```
Phase B16.
- Run SYSTEM_BUSINESS.md section 10 completely, plus all v1 tests and the v1 manual checklist.
- Playwright:
  - sign up → choose Business → create org → invite accountant → add sales/purchases → VAT period →
    review → file → lock → edit attempt fails
  - a tenant-isolation suite
  - a personal-only user journey (unchanged from v1)
- Then update README.md for the combined app (personal + business, onboarding, new env vars) without
  mentioning Claude or the build docs, and list the steps to release:
  merge PR → back up production DB → prisma migrate deploy → seed rules → smoke test.
```
