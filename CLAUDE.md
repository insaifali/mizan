# Rules for Claude in this repository

You are helping a beginner build **Mizan**, a personal income tax & zakat tracker.

## Always
- Read `SYSTEM.md` before any task — it is the source of truth for features, maths and design.
  For UI work, also look at `docs/design-reference.png`.
- Build in the phases listed in `docs/PROMPTS.md`, one phase at a time. When the user says
  "next phase", read the next phase in that file and do it.
- At the end of every phase: explain what changed in plain English, list what the user should
  test in the browser, and suggest a git commit message. Then stop and wait.
- Check the CURRENT official docs before using any library API you are unsure about
  (Next.js 16, Prisma 7, Clerk, Tailwind v4, shadcn/ui, Zod 4, Vitest 5). Versions are in package.json.

## Code rules
- TypeScript strict. Next.js App Router. Server Components by default; `"use client"` only when needed.
- Mutations use Server Actions in `src/server/`. Validate every input with Zod on the server.
- Every database query must be filtered by the signed-in user's id. Never trust ids from the client.
- MONEY: always `Decimal` (src/lib/money.ts) in code and Prisma `Decimal` in the database.
  Never use JavaScript `number` for money maths. Convert to number only for charts/display.
- Tax and zakat maths lives ONLY in `src/lib/engines/` as pure functions with Vitest tests.
  Never duplicate the maths in components or server actions — call the engines.
  If you change an engine, add/adjust tests and run `npm test` until green.
- Dates for transactions are date-only (UTC). Use the engine helpers for tax-year ranges.
- Prisma 7: client is generated to `src/generated/prisma`, import it via `@/lib/db`.
  After changing `prisma/schema.prisma` run `npm run db:migrate -- --name <change>`.
- Do not upgrade Prisma to v8 (it is a different API).

## UI rules (SYSTEM.md section 8)
- shadcn/ui + Tailwind v4 using the tokens in `src/app/globals.css`. Never hard-code hex colours.
- Warm dark glass look: `.panel` cards, lime `primary` for actions/active state, `gold` for gauges.
- Outfit font, tabular numbers, Lucide icons at 18px / 1.75 stroke. No emojis, no extra gradients.
- Mobile-first and responsive. Check 375px, 768px and 1280px. Touch targets ≥ 44px.
- Show tax/zakat results as estimates, with the profile name and its source.

## Never
- Never edit or print the values in `.env.local`, and never commit it.
- Never delete user data or run destructive database commands (`migrate reset`, `db push --force-reset`)
  without asking first.
