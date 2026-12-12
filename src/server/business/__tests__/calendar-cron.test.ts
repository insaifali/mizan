import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/compliance/route";

const mocks = vi.hoisted(() => ({
  organisations: vi.fn(),
  members: vi.fn(),
  claim: vi.fn(),
  update: vi.fn(),
  loadMonth: vi.fn(),
  send: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    organisation: { findMany: mocks.organisations },
    membership: { findMany: mocks.members },
    calendarReminder: { createMany: mocks.claim, update: mocks.update },
  },
}));
vi.mock("@/lib/business/smtp", () => ({
  savedSmtpSettings: { safeParse: () => ({ success: true }) },
}));
vi.mock("@/server/business/calendar", () => ({
  calendarLabels: { VAT_PAYMENT: "VAT payment" },
  calendarWriteRoles: ["OWNER", "ACCOUNTANT"],
  loadCalendarMonth: mocks.loadMonth,
}));
vi.mock("@/server/business/invite-delivery", () => ({ sendBusinessMail: mocks.send }));
vi.mock("@/server/business/vat", () => ({ vatToday: () => "2026-12-30" }));

function request(secret?: string) {
  return new Request("http://localhost/api/cron/compliance", {
    headers: secret ? { Authorization: `Bearer ${secret}` } : {},
  });
}

describe("compliance reminder cron", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CRON_SECRET", "fixture-secret");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects unauthenticated requests before querying the database", async () => {
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request("wrong"))).status).toBe(401);
    expect(mocks.organisations).not.toHaveBeenCalled();
  });

  it("claims both reminder windows across a month boundary and skips completed items and repeats", async () => {
    mocks.organisations.mockResolvedValue([
      { id: "company", legalName: "Test company", smtpSettings: {} },
    ]);
    mocks.members.mockResolvedValue([
      { userId: "accountant", user: { email: "accountant@example.com" } },
    ]);
    mocks.loadMonth
      .mockResolvedValueOnce({
        items: [{ kind: "VAT_PAYMENT", dueDate: "2026-12-31", key: "one", status: "DUE_SOON" }],
      })
      .mockResolvedValueOnce({
        items: [
          { kind: "VAT_PAYMENT", dueDate: "2027-01-06", key: "seven", status: "DUE_SOON" },
          { kind: "VAT_PAYMENT", dueDate: "2027-01-06", key: "paid", status: "DONE" },
        ],
      });
    mocks.loadMonth.mockImplementation(async (_org, month) => ({
      items:
        month === "2026-12"
          ? [{ kind: "VAT_PAYMENT", dueDate: "2026-12-31", key: "one", status: "DUE_SOON" }]
          : [{ kind: "VAT_PAYMENT", dueDate: "2027-01-06", key: "seven", status: "DUE_SOON" }],
    }));
    mocks.claim
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValue({ count: 0 });
    mocks.send.mockResolvedValue("sent");

    expect((await (await GET(request("fixture-secret"))).json()).sent).toBe(2);
    expect((await (await GET(request("fixture-secret"))).json()).sent).toBe(0);
    expect(mocks.members).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organisationId: "company", role: { in: ["OWNER", "ACCOUNTANT"] } },
      }),
    );
    expect(mocks.claim).toHaveBeenCalledTimes(4);
    expect(mocks.claim.mock.calls.slice(0, 2).map(([call]) => call.data.daysBefore)).toEqual([
      1, 7,
    ]);
    expect(mocks.send).toHaveBeenCalledTimes(2);
  });
});
