import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { savedSmtpSettings } from "@/lib/business/smtp";
import { calendarLabels, calendarWriteRoles, loadCalendarMonth } from "@/server/business/calendar";
import { sendBusinessMail } from "@/server/business/invite-delivery";
import { activeOrganisation } from "@/lib/business/retention";
import { vatToday } from "@/server/business/vat";

export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const headers = { "Cache-Control": "no-store" };
  if (
    !secret ||
    !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))
  ) {
    return new Response("Unauthorized", { status: 401, headers });
  }

  const today = vatToday();
  const targets = [1, 7].map((daysBefore) => ({
    daysBefore,
    date: new Date(Date.parse(today) + daysBefore * 86_400_000).toISOString().slice(0, 10),
  }));
  const months = [...new Set(targets.map(({ date }) => date.slice(0, 7)))];
  const organisations = await prisma.organisation.findMany({
    where: {
      ...activeOrganisation(),
      memberships: { some: { role: { in: [...calendarWriteRoles] } } },
    },
  });
  const counts = { sent: 0, failed: 0, unconfigured: 0 };
  for (const org of organisations) {
    try {
      if (!savedSmtpSettings.safeParse(org.smtpSettings).success) {
        counts.unconfigured++;
        continue;
      }
      const calendars = await Promise.all(
        months.map((month) => loadCalendarMonth(org, month, today)),
      );
      const due = calendars.flatMap(({ items }) => items).filter((item) => item.status !== "DONE");
      if (!due.length) continue;
      const members = await prisma.membership.findMany({
        where: { organisationId: org.id, role: { in: [...calendarWriteRoles] } },
        select: { userId: true, user: { select: { email: true } } },
      });
      for (const item of due) {
        const target = targets.find(({ date }) => date === item.dueDate);
        if (!target) continue;
        for (const member of members) {
          if (!member.user.email) continue;
          const key = {
            organisationId: org.id,
            obligationKey: item.key,
            recipientId: member.userId,
            daysBefore: target.daysBefore,
          };
          const claim = await prisma.calendarReminder.createMany({
            data: key,
            skipDuplicates: true,
          });
          if (!claim.count) continue;

          const label = calendarLabels[item.kind];
          const status = await sendBusinessMail(org.id, org.smtpSettings, {
            to: member.user.email,
            subject: `Mizan reminder: ${label}`,
            text: `${org.legalName}: ${label} is due on ${item.dueDate} (in ${target.daysBefore} ${target.daysBefore === 1 ? "day" : "days"}). Open Calendar in your Mizan business workspace for details.`,
          });
          await prisma.calendarReminder.update({
            where: { organisationId_obligationKey_recipientId_daysBefore: key },
            data: { status: status.toUpperCase() },
          });
          counts[status]++;
        }
      }
    } catch {
      counts.failed++;
    }
  }

  return Response.json(counts, { status: counts.failed ? 500 : 200, headers });
}
