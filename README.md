# Mizan — Tax & Zakat Tracker (starter)

Personal income tax and zakat tracker built with Next.js 16, React 19, TypeScript, Tailwind CSS v4,
shadcn/ui, Prisma 7 + PostgreSQL (Neon) and Clerk.

- **SYSTEM.md** — the full system explained: what it does, how it works, the maths, the design.
- **CLAUDE.md** — rules Claude follows in this repo.
- **docs/PROMPTS.md** — the kickoff prompt and one prompt per build phase.
- **docs/design-reference.png** — the visual reference for the UI.

---

## Start here (beginner, step by step)

### 1. Install the tools (one time)
| Tool | Where | Check it worked |
|---|---|---|
| Node.js **24 LTS** | nodejs.org → "LTS" | `node -v` shows v24.x |
| Git | git-scm.com | `git -v` |
| VS Code + Claude extension | code.visualstudio.com | — |
| GitHub account | github.com | Sign in inside VS Code (Accounts icon, bottom left) |

### 2. Open the project
1. Unzip this folder somewhere simple, e.g. `Documents/mizan`.
2. VS Code → **File → Open Folder…** → choose the `mizan` folder.
3. When VS Code asks to install **recommended extensions**, click **Install**.
4. Open a terminal: **Ctrl + `** (the key under Esc).

### 3. Install and run
```bash
npm install
npm run dev
```
Open **http://localhost:3000**. You should see **"Setup is running"** and **LKR 420,000.00**.
Press **Ctrl + C** in the terminal to stop the server.

```bash
npm test          # the tax & zakat engine tests — all should pass
```

### 4. Put it on GitHub
1. Click the **Source Control** icon on the left → **Publish to GitHub** → choose **private**.
2. Check that **`.env.local` is NOT** in the list of files (it holds your secrets and is ignored on purpose).

### 5. Start building with Claude
Open Claude in VS Code, paste the **Kickoff prompt** from `docs/PROMPTS.md`, and follow along.
After each phase: test, commit (Source Control → message → Commit → Sync), then type `next phase`.

### 6. Accounts you'll need (Claude will tell you when)
- **Neon** (neon.tech, free) — database. Phase 1. Copy the *pooled* and *direct* connection strings
  into `DATABASE_URL` and `DIRECT_URL` in `.env.local`.
- **Clerk** (clerk.com, free) — sign-in. Phase 3. Copy the two API keys into `.env.local`.

After editing `.env.local`, always restart `npm run dev`.

---

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Start the app at localhost:3000 |
| `npm test` | Run the tax & zakat engine tests |
| `npm run typecheck` / `npm run lint` | Check code for errors |
| `npm run build` then `npm start` | Production build, run locally |
| `npm run db:migrate -- --name <change>` | Apply database schema changes |
| `npm run db:seed` | Load preset tax profiles and categories |
| `npm run db:studio` | Open a visual database browser |
| `npm run upgrade:latest` | Update all packages to their newest versions (keeps Prisma on v7) |

## Versions (pinned on 11 Dec 2026)
| Package | Version | Note |
|---|---|---|
| next / eslint-config-next | 16.5 | A Next.js security release is scheduled for **15 Dec 2026** — run `npm run upgrade:latest` after that date. |
| react / react-dom | 19.2 | |
| prisma / @prisma/client / @prisma/adapter-pg | 7.10 | Prisma 8 is a ground-up rewrite with a different API; this project stays on Prisma 7 (fully supported). |
| @clerk/nextjs | 7.10 | Uses `src/proxy.ts` (Next.js 16 naming). |
| tailwindcss / @tailwindcss/postcss | 4.3 | CSS-first config in `src/app/globals.css`. |
| zod | 4.6 | |
| vitest | 5.1 | |
| others | latest at install | `npm run upgrade:latest` moves them to the newest release. |

## Disclaimer
Mizan gives estimates for planning. It is not tax, legal or religious advice.
