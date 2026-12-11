# Prompts for Claude in VS Code

How to use this file:
1. Paste the **Kickoff prompt** into Claude in VS Code once.
2. After each phase, test what Claude tells you to test, commit, and type **`next phase`**.
   Claude reads the next phase from this file by itself.
3. If you prefer, you can copy a phase prompt below and paste it directly instead.

---

## Kickoff prompt (paste this first)

```
You are helping me, a beginner, build Mizan — a personal income tax and zakat tracker.
Before doing anything, read CLAUDE.md and all of SYSTEM.md, and look at docs/design-reference.png.

This folder is a starter project. The config, Prisma schema, seed data, design tokens and the
tax/zakat engines with their tests already exist. Do not rewrite them unless a phase asks you to.

We will build in the phases listed in docs/PROMPTS.md, ONE phase at a time. Do Phase 0 now.
At the end of every phase: explain what you did in plain English, tell me exactly what to test,
suggest a git commit message, and then wait until I type "next phase".
```

---

## Phase 0 — Check the setup and update packages

```
Phase 0:
1. Check my Node.js version. It must be 22.18 or newer (24 LTS recommended). If it is too old,
   tell me how to install Node 24 LTS on my computer and stop.
2. Run `npm run upgrade:latest` to move every package to its newest compatible version
   (Prisma is deliberately kept on v7). Then run `npm run typecheck`, `npm test` and `npm run lint`
   and fix anything the upgrades broke, checking the current docs of any package whose API changed.
3. Run `npm run dev` and tell me what to open to confirm the starter page shows
   "Setup is running" and LKR 420,000.00.
4. Do not touch the values in .env.local. Tell me which values I must fill in for Phase 1 and
   exactly where to find them.
```

## Phase 1 — Database

```
Phase 1 (database). I have filled DATABASE_URL and DIRECT_URL in .env.local from Neon.
1. Run `npm run db:migrate -- --name init`, then `npm run db:seed`.
2. Open `npm run db:studio` and show me how to confirm there are 3 tax profiles
   (Sri Lanka 2025/26, Sri Lanka 2026/27, Blank template) and 16 categories.
3. If anything fails, explain the error simply and fix it.
```

## Phase 2 — Engines and validation

```
Phase 2 (engines + validation). Read src/lib/money.ts and src/lib/engines/*.
1. Explain each engine function to me simply, with one example each.
2. Run `npm test` and confirm every test passes. Add tests for any edge case from SYSTEM.md
   sections 6.5 and 7.4 that is missing.
3. Create src/lib/validation.ts with Zod schemas shared by forms and server actions for:
   transaction, tax profile (with brackets — same rules as validateTaxRules), tax payment,
   asset, liability, metal price, and user settings. Amounts are strings of up to 2 decimals.
```

## Phase 3 — Sign-in (Clerk)

```
Phase 3 (auth). I have filled the Clerk keys in .env.local.
Add Clerk following the CURRENT Clerk + Next.js 16 docs:
- src/proxy.ts using clerkMiddleware(); protect everything in the (app) route group.
- ClerkProvider in the root layout; sign-in and sign-up pages at /sign-in and /sign-up,
  styled to match SYSTEM.md section 8 (use Clerk's appearance options with our CSS variables).
- src/server/user.ts with getCurrentUser(): finds the User by clerkId, or creates it on first
  visit with email, name and the "preset-lk-2026-27" tax profile as active.
Then tell me how to test: sign up, sign out, sign in, and check the User row in Prisma Studio.
```

## Phase 4 — App shell and design

```
Phase 4 (design). Look at docs/design-reference.png and follow SYSTEM.md section 8 closely.
1. Add the shadcn/ui components we need: button, card, input, label, select, table, dialog, sheet,
   form, tabs, badge, dropdown-menu, command, sonner, skeleton, separator, tooltip, switch.
   Make sure they use our tokens in globals.css.
2. Build the (app) layout: floating sidebar panel (gold logo tile, nav with lime active pill,
   count badges, user card), floating top bar (breadcrumb, ⌘K search opening a command menu,
   lime "+ New" button, theme toggle, bell). Mobile: floating bottom nav with a lime round + button.
3. Build the Dashboard layout with placeholder data: page header, hero chart card with the month
   strip, the semicircle SVG gauge card with three mini stats, four stat cards, recent entries.
4. Replace the starter page at / with a simple, professional landing page that links to sign-in.
Match the reference's spacing, radius and glass look. Check 375px, 768px and 1280px.
```

## Phase 5 — Entries (daily income and expenses)

```
Phase 5 (entries). Build the Entries page (SYSTEM.md sections 1 and 8.4):
- Quick-add form in a sheet (right on desktop, bottom on mobile) with React Hook Form + Zod:
  date, income/expense, category, amount, taxable toggle (income only), note. Remember the last category.
- Table with filters (date range, type, category, search), edit and delete with confirmation,
  pagination, empty state. Stacked rows on mobile.
- Server actions in src/server/transactions.ts. Every query filtered by the current user.
- The "+ New" button in the top bar and the mobile + button open the quick-add sheet from anywhere.
```

## Phase 6 — Tax profiles (rules for any country)

```
Phase 6 (tax profiles). Build Settings → Tax profiles exactly as SYSTEM.md section 6.6 describes:
- List built-in presets (read-only, with status chip and source link) and the user's own profiles.
- Duplicate a preset, create from blank, edit name/country/currency/tax-year start/relief/brackets
  in an editable table (rate typed as %, stored as a fraction), delete own profiles.
- Live preview: type a sample income and see the bracket breakdown update (use calculateAnnualTax).
- Set the active profile. Validate with the Zod schema and validateTaxRules on the server.
```

## Phase 7 — Tax page

```
Phase 7 (tax). Build the Tax page as SYSTEM.md 6.4 and 8.5 describe:
- Tax-year switcher; active profile name, status chip and source link.
- Income to date, tax to date, projected annual income and tax (labelled "projection"),
  option to type my own expected annual income instead.
- Bracket breakdown (horizontal stacked bar + table), effective and marginal rate.
- Tax already paid (TaxPayment: add/edit/delete) and the suggested monthly set-aside.
- Gauge card: set aside vs projected tax. Add the "estimate" disclaimer.
All maths must call src/lib/engines/tax.ts.
```

## Phase 8 — Wealth and metal prices

```
Phase 8 (wealth). Build the Wealth page:
- Assets table (kind, label, amount or grams + karat/purity, zakatable toggle) and liabilities
  table (amount, due within a year). Add/edit/delete in sheets.
- Metal price card: enter today's gold and silver price per gram (pure) in my currency,
  stored in MetalPrice with source "manual"; show the latest price and its date.
```

## Phase 9 — Zakat

```
Phase 9 (zakat). Build the Zakat page using src/lib/engines/zakat.ts (SYSTEM.md section 7):
- Nisab value and the price date used, zakatable wealth breakdown, gauge of wealth as % of nisab.
- Hawl progress (day X of 354) using evaluateHawl; save the returned hawlStartDate on the user.
- When DUE: show the amount, create a ZakatRecord, and let me mark it paid (full or partial).
- History of ZakatRecords. Settings for nisab standard, method (annual wealth / on receipt) and hawl rule.
- If no metal price exists yet, show an empty state asking me to add one on the Wealth page.
- Add the note: "Confirm your calculation with a qualified scholar."
```

## Phase 10 — Dashboard with real data

```
Phase 10 (dashboard). Replace all placeholder data on the Dashboard with real data:
stat cards, 12-month income vs expense chart (Recharts) for the current tax year, month strip
that filters the page, zakat gauge, set-aside progress, and recent entries. Add loading skeletons.
```

## Phase 11 — Reports

```
Phase 11 (reports). Build the Reports page:
- CSV export of transactions for a date range (opens correctly in Excel).
- A printable yearly tax summary page (print CSS): profile + source, income by category,
  bracket breakdown, tax paid, estimate disclaimer. Users save it as PDF from the browser.
```

## Phase 12 — Polish and full test

```
Phase 12 (polish + testing). Go through SYSTEM.md section 10 completely:
- Run typecheck, lint, test and build; fix everything.
- Security review: every server action checks the user and filters by userId; no secrets in client code.
- Accessibility and responsive review at 375/768/1280px; empty, loading and error states everywhere.
- Optional: set up Playwright and write one end-to-end test (sign in → add income → tax page shows it).
Then give me the manual test checklist from section 10.2 to tick off myself.
```
