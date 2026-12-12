import { allowOperation, rateLimitResponse } from "@/server/operation-limit";
import { prisma } from "@/lib/db";
import { dateAtUtcMidnight } from "@/lib/entries";
import { entriesCsv, reportDatesSchema } from "@/lib/reports";
import { getCurrentUser } from "@/server/user";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  const params = new URL(request.url).searchParams;
  const dates = reportDatesSchema.safeParse({ from: params.get("from"), to: params.get("to") });
  if (!dates.success) {
    return new Response(dates.error.issues[0].message, {
      status: 400,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const { from, to } = dates.data;
  if (!(await allowOperation(user.id, null, "export"))) return rateLimitResponse("export");
  const rows = await prisma.transaction.findMany({
    where: { userId: user.id, date: { gte: dateAtUtcMidnight(from), lte: dateAtUtcMidnight(to) } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: { date: true, type: true, category: true, amount: true, taxable: true, note: true },
  });
  const csv = entriesCsv(
    rows.map(({ date, amount, ...row }) => ({
      ...row,
      date: date.toISOString().slice(0, 10),
      amount: amount.toFixed(2),
    })),
    user.currency,
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mizan-entries-${from}-to-${to}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
