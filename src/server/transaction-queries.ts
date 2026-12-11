import "server-only";

import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight, type EntryFilters, type EntryRow } from "@/lib/entries";
import { getCurrentUser } from "./user";

const PAGE_SIZE = 10;

export const getEntryCategories = cache(async () => {
  const user = await getCurrentUser();
  return prisma.category.findMany({
    where: { OR: [{ ownerId: null }, { ownerId: user.id }] },
    select: { type: true, name: true },
    distinct: ["type", "name"],
    orderBy: { name: "asc" },
  });
});

export async function getEntries(filters: EntryFilters) {
  const user = await getCurrentUser();
  const search = filters.search.replace(/[\\%_]/g, "\\$&");
  const where: Prisma.TransactionWhereInput = {
    userId: user.id,
    type: filters.type,
    category: filters.category,
    date: {
      gte: filters.from && dateAtUtcMidnight(filters.from),
      lte: filters.to && dateAtUtcMidnight(filters.to),
    },
    OR: search
      ? [
          { category: { contains: search, mode: "insensitive" } },
          { note: { contains: search, mode: "insensitive" } },
        ]
      : undefined,
  };

  return prisma.$transaction(
    async (tx) => {
      const total = await tx.transaction.count({ where });
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      const page = Math.min(filters.page, pages);
      const rows = await tx.transaction.findMany({
        where,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          date: true,
          type: true,
          category: true,
          amount: true,
          taxable: true,
          note: true,
        },
      });

      const entries: EntryRow[] = rows.map(({ date, amount, ...row }) => ({
        ...row,
        date: date.toISOString().slice(0, 10),
        amount: amount.toFixed(2),
      }));
      return { entries, total, pages, page };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
