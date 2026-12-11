/**
 * Seeds built-in tax profiles and default categories.
 * Run with:  npm run db:seed
 * Safe to run many times (uses fixed ids + upsert).
 *
 * ONLY add tax rules here that you have checked against an official source,
 * and always fill in sourceUrl / sourceNote.
 */
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type ProfileStatus, type TxType } from "../src/generated/prisma/client";

config({ path: ".env.local" });

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

type PresetProfile = {
  id: string;
  name: string;
  countryCode: string;
  currency: string;
  yearStartMonth: number;
  yearStartDay: number;
  personalRelief: string;
  status: ProfileStatus;
  sourceUrl: string | null;
  sourceNote: string;
  validFrom: string;
  validTo: string | null;
  brackets: { width: string | null; rate: string }[];
};

// Sri Lanka — Inland Revenue Act No. 24 of 2017 as amended.
// Relief Rs 1,800,000; 6% / 18% / 24% / 30% on bands of 1,000,000 / 500,000 / 500,000 / 500,000; 36% on the balance.
const LK_BRACKETS = [
  { width: "1000000", rate: "0.06" },
  { width: "500000", rate: "0.18" },
  { width: "500000", rate: "0.24" },
  { width: "500000", rate: "0.30" },
  { width: null, rate: "0.36" },
];

const PRESETS: PresetProfile[] = [
  {
    id: "preset-lk-2025-26",
    name: "Sri Lanka 2025/26",
    countryCode: "LK",
    currency: "LKR",
    yearStartMonth: 4,
    yearStartDay: 1,
    personalRelief: "1800000",
    status: "ENACTED",
    sourceUrl: "https://www.ird.gov.lk",
    sourceNote: "Individual rates, YA 2025/26 (CMA Sri Lanka tax rate card). Verify on ird.gov.lk.",
    validFrom: "2025-04-01",
    validTo: "2026-03-31",
    brackets: LK_BRACKETS,
  },
  {
    id: "preset-lk-2026-27",
    name: "Sri Lanka 2026/27",
    countryCode: "LK",
    currency: "LKR",
    yearStartMonth: 4,
    yearStartDay: 1,
    personalRelief: "1800000",
    status: "ENACTED",
    sourceUrl: "https://www.ird.gov.lk",
    sourceNote:
      "Same rates as 2025/26. Budget 2027 proposes changes from 1 Apr 2027 — add a new profile once enacted.",
    validFrom: "2026-04-01",
    validTo: "2027-03-31",
    brackets: LK_BRACKETS,
  },
  {
    id: "preset-blank",
    name: "Blank template",
    countryCode: "XX",
    currency: "USD",
    yearStartMonth: 1,
    yearStartDay: 1,
    personalRelief: "0",
    status: "CUSTOM",
    sourceUrl: null,
    sourceNote: "Duplicate this and enter your own country's official rules.",
    validFrom: "2000-01-01",
    validTo: null,
    brackets: [{ width: null, rate: "0" }],
  },
];

const CATEGORIES: { id: string; name: string; type: TxType }[] = [
  ...["Salary", "Business", "Freelance", "Rental", "Tours", "Investment", "Gift", "Other income"].map(
    (name) => ({ id: `cat-in-${slug(name)}`, name, type: "INCOME" as const }),
  ),
  ...["Food", "Transport", "Utilities", "Rent", "Business expense", "Health", "Education", "Other expense"].map(
    (name) => ({ id: `cat-ex-${slug(name)}`, name, type: "EXPENSE" as const }),
  ),
];

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

async function main() {
  for (const p of PRESETS) {
    const { brackets, id, ...data } = p;
    const fields = {
      ...data,
      ownerId: null,
      validFrom: new Date(`${p.validFrom}T00:00:00Z`),
      validTo: p.validTo ? new Date(`${p.validTo}T00:00:00Z`) : null,
    };
    await prisma.taxProfile.upsert({ where: { id }, create: { id, ...fields }, update: fields });
    await prisma.taxBracket.deleteMany({ where: { profileId: id } });
    await prisma.taxBracket.createMany({
      data: brackets.map((b, i) => ({ profileId: id, order: i + 1, width: b.width, rate: b.rate })),
    });
  }

  for (const c of CATEGORIES) {
    await prisma.category.upsert({
      where: { id: c.id },
      create: { ...c, ownerId: null },
      update: { name: c.name, type: c.type },
    });
  }

  console.log(`Seeded ${PRESETS.length} tax profiles and ${CATEGORIES.length} categories.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
